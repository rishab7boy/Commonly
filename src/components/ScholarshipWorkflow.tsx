import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { TypedFormDefinition } from '../types/commonly';
import {
  downloadBytes,
  generateA4TextPdf,
  UnsupportedCharacterError,
} from '../utils/pdfExport';
import { sanitizeInput, validateField } from '../utils/validation';

interface ScholarshipWorkflowProps {
  form: TypedFormDefinition;
  initialPrefill?: Record<string, string>;
  onBackToLibrary: () => void;
}

type Stage = 'explain' | 'collect' | 'review' | 'export';

function formatScholarshipLetter(values: Record<string, string>): string {
  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const percentageLine = values.lastExamPercentage?.trim()
    ? `Last Examination Score: ${values.lastExamPercentage.trim()}%\n`
    : '';

  return [
    values.fullName || '[Your Full Name]',
    `${values.courseAndYear || '[Course and Year]'}, ${values.institution || '[Institution]'}`,
    `Email: ${values.email || '[Email]'} | Mobile: ${values.mobile || '[Mobile]'}`,
    `Date of Birth: ${values.dob || '[Date of Birth]'}`,
    '',
    `Date: ${today}`,
    '',
    'To,',
    values.addressedTo || '[Scholarship Office / Authority]',
    values.institution || '[Institution]',
    '',
    `Subject: Application for ${values.scholarshipName || '[Scholarship Name]'}`,
    '',
    'Respected Sir / Madam,',
    '',
    `I am ${values.fullName || '[Your Name]'}, currently enrolled in ${values.courseAndYear || '[Course and Year]'} at ${values.institution || '[Institution]'}. I am writing to formally apply for the ${values.scholarshipName || '[Scholarship Name]'}.`,
    '',
    values.reason || '[Reason for applying]',
    '',
    percentageLine
      ? `${percentageLine}I confirm that the details stated in this application are accurate to the best of my knowledge, and I am ready to submit supporting academic and identity documents as required by the official notice.`
      : 'I confirm that the details stated in this application are accurate to the best of my knowledge, and I am ready to submit supporting academic and identity documents as required by the official notice.',
    '',
    'Thank you for considering my application.',
    '',
    'Yours sincerely,',
    values.fullName || '[Your Full Name]',
    `Mobile: ${values.mobile || '[Mobile]'}`,
    `Email: ${values.email || '[Email]'}`,
  ].join('\n');
}

export function ScholarshipWorkflow({
  form,
  initialPrefill,
  onBackToLibrary,
}: ScholarshipWorkflowProps) {
  const [stage, setStage] = useState<Stage>('explain');
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({
    scholarshipName: initialPrefill?.scholarshipName ?? '',
    institution: initialPrefill?.institution ?? '',
  }));
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [confirmedTruth, setConfirmedTruth] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deletedNotice, setDeletedNotice] = useState(false);

  useEffect(() => {
    if (initialPrefill && (initialPrefill.scholarshipName || initialPrefill.institution)) {
      setAnswers((prev) => ({
        ...prev,
        scholarshipName: initialPrefill.scholarshipName || prev.scholarshipName || '',
        institution: initialPrefill.institution || prev.institution || '',
      }));
    }
  }, [initialPrefill]);

  const currentField = form.fields[stepIndex];
  const letterText = useMemo(() => formatScholarshipLetter(answers), [answers]);

  const stageOrder: Array<{ key: Stage; label: string }> = [
    { key: 'explain', label: '1. Explain' },
    { key: 'collect', label: '2. Collect & Validate' },
    { key: 'review', label: '3. Review & Preview' },
    { key: 'export', label: '4. Export' },
  ];

  const handleDeleteAll = () => {
    setAnswers({});
    setStepIndex(0);
    setFieldError(null);
    setConfirmedTruth(false);
    setPdfBytes(null);
    setExportError(null);
    setStage('explain');
    setDeletedNotice(true);
    window.setTimeout(() => setDeletedNotice(false), 3500);
  };

  const handleFieldNext = (e: FormEvent) => {
    e.preventDefault();
    if (!currentField) return;
    const raw = answers[currentField.id] ?? '';
    const cleaned = sanitizeInput(raw);
    const err = validateField(cleaned, currentField.validation);
    if (err) {
      setFieldError(err);
      return;
    }

    setAnswers((prev) => ({ ...prev, [currentField.id]: cleaned }));
    setFieldError(null);

    if (stepIndex < form.fields.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      setStage('review');
    }
  };

  const handleEditField = (index: number) => {
    setStepIndex(index);
    setFieldError(null);
    setConfirmedTruth(false);
    setPdfBytes(null);
    setExportError(null);
    setStage('collect');
  };

  const handleCreatePdf = async () => {
    if (!confirmedTruth) return;
    setIsExporting(true);
    setExportError(null);

    // Re-validate all 10 fields before PDF creation
    for (let i = 0; i < form.fields.length; i++) {
      const f = form.fields[i];
      const err = validateField(answers[f.id] ?? '', f.validation);
      if (err) {
        setIsExporting(false);
        setStepIndex(i);
        setFieldError(err);
        setStage('collect');
        return;
      }
    }

    try {
      const bytes = await generateA4TextPdf({
        headerLabel: 'COMMONLY — Generated Application Draft (Not an official portal form)',
        title: `Application for ${answers.scholarshipName || 'Scholarship'}`,
        bodyText: letterText,
        footerNote: 'Prepared with Commonly. Verify against the official notice before submission.',
      });
      setPdfBytes(bytes);
      setStage('export');
    } catch (err) {
      if (err instanceof UnsupportedCharacterError) {
        setExportError(err.message);
      } else {
        setExportError('Could not generate the PDF file. Please review your entries and try again.');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfBytes) return;
    const safeName = (answers.fullName || 'scholarship')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    downloadBytes(pdfBytes, `${safeName || 'scholarship'}_application_letter.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToLibrary}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>All forms</span>
        </button>

        <button
          type="button"
          onClick={handleDeleteAll}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 transition-colors hover:border-neutral-950 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white dark:hover:bg-neutral-900"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Delete my answers</span>
        </button>
      </div>

      {deletedNotice && (
        <div
          role="status"
          className="rounded-xl border border-neutral-950 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
        >
          All answers have been cleared from browser memory.
        </div>
      )}

      {/* Stage Stepper */}
      <nav aria-label="Form workflow steps">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stageOrder.map((item) => {
            const active = stage === item.key;
            return (
              <li
                key={item.key}
                className={`rounded-xl border px-3 py-2.5 text-xs font-medium ${
                  active
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400'
                }`}
              >
                {item.label}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Stage 1: Explain */}
      {stage === 'explain' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {form.category} · {form.formatNote}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            {form.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
            {form.purpose}
          </p>

          <dl className="mt-6 grid gap-4 border-y border-neutral-100 py-5 text-sm sm:grid-cols-3 dark:border-neutral-800">
            <div>
              <dt className="text-xs text-neutral-500 dark:text-neutral-400">Issuing authority</dt>
              <dd className="mt-1 font-medium text-neutral-950 dark:text-white">{form.authority}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500 dark:text-neutral-400">Official portal</dt>
              <dd className="mt-1">
                <a
                  href={form.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-neutral-950 underline hover:opacity-75 dark:text-white"
                >
                  <span>{form.officialLabel}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500 dark:text-neutral-400">Last reviewed</dt>
              <dd className="mt-1 font-mono tabular-nums text-neutral-950 dark:text-white">
                {form.reviewedOn}
              </dd>
            </div>
          </dl>

          <div className="mt-6 space-y-2">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              What we will collect (10 simple steps):
            </h3>
            <ul className="grid gap-1.5 text-sm text-neutral-600 sm:grid-cols-2 dark:text-neutral-400">
              {form.fields.map((f, idx) => (
                <li key={f.id} className="flex items-baseline gap-2">
                  <span className="font-mono text-xs tabular-nums text-neutral-400">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{f.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setStage('collect')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <span>Start filling step by step</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Stage 2: Collect & Validate */}
      {stage === 'collect' && currentField && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-center justify-between gap-4">
            <p className="font-mono text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
              Step {stepIndex + 1} of {form.fields.length}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {currentField.validation.required ? 'Required' : 'Optional'}
            </p>
          </div>

          {/* Progress Bar */}
          <div
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
            role="progressbar"
            aria-valuenow={stepIndex + 1}
            aria-valuemin={1}
            aria-valuemax={form.fields.length}
          >
            <div
              className="h-full bg-neutral-950 transition-all duration-200 dark:bg-white"
              style={{ width: `${((stepIndex + 1) / form.fields.length) * 100}%` }}
            />
          </div>

          <form onSubmit={handleFieldNext} className="mt-6 space-y-4" noValidate>
            <div className="space-y-2">
              <label
                htmlFor={`field-${currentField.id}`}
                className="block text-xl font-bold tracking-tight text-neutral-950 dark:text-white"
              >
                {currentField.label}
              </label>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {currentField.help}
              </p>
            </div>

            {currentField.validation.type === 'textarea' ? (
              <div className="space-y-1.5">
                <textarea
                  id={`field-${currentField.id}`}
                  rows={5}
                  value={answers[currentField.id] ?? ''}
                  onChange={(e) => {
                    setAnswers((prev) => ({ ...prev, [currentField.id]: e.target.value }));
                    if (fieldError) setFieldError(null);
                  }}
                  placeholder={currentField.placeholder}
                  className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
                />
                <p className="font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
                  {(answers[currentField.id] ?? '').trim().length} / {currentField.validation.minLength ?? 0} minimum characters
                </p>
              </div>
            ) : (
              <input
                id={`field-${currentField.id}`}
                type={currentField.validation.type ?? 'text'}
                step={currentField.validation.type === 'number' ? 'any' : undefined}
                value={answers[currentField.id] ?? ''}
                onChange={(e) => {
                  setAnswers((prev) => ({ ...prev, [currentField.id]: e.target.value }));
                  if (fieldError) setFieldError(null);
                }}
                placeholder={currentField.placeholder}
                className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
              />
            )}

            {fieldError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 px-3.5 py-2.5 text-sm font-medium text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{fieldError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setFieldError(null);
                  if (stepIndex > 0) {
                    setStepIndex((prev) => prev - 1);
                  } else {
                    setStage('explain');
                  }
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>
                  {stepIndex === form.fields.length - 1 ? 'Review answers' : 'Save & continue'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Stage 3: Review & Preview */}
      {stage === 'review' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Answers list with Edit buttons */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
            <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
              Review your answers
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Check every answer carefully. Use Edit to change any field.
            </p>

            <dl className="mt-5 divide-y divide-neutral-100 dark:divide-neutral-800">
              {form.fields.map((f, idx) => (
                <div key={f.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {f.label}
                    </dt>
                    <dd className="mt-1 break-words text-sm font-medium text-neutral-950 dark:text-white">
                      {answers[f.id]?.trim() || 'Not provided (optional)'}
                    </dd>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleEditField(idx)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
              ))}
            </dl>
          </div>

          {/* Right: Live letter preview + Confirmation + Create PDF */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Live letter preview · {form.formatNote}
              </p>
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                {letterText}
              </pre>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={confirmedTruth}
                  onChange={(e) => setConfirmedTruth(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-neutral-950 dark:accent-white"
                />
                <span className="text-sm font-medium text-neutral-950 dark:text-white">
                  I have checked these details. They are true and they are mine.
                </span>
              </label>

              {exportError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-white p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-[#0A0A0A] dark:text-white"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{exportError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={!confirmedTruth || isExporting}
                onClick={handleCreatePdf}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>{isExporting ? 'Creating A4 PDF...' : 'Create PDF'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stage 4: Export */}
      {stage === 'export' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
            <div>
              <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">
                Your A4 PDF letter is ready
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Generated directly in your browser. Nothing was uploaded or submitted anywhere.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setStage('review')}
              className="min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
            >
              Back to Review
            </button>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 space-y-3 dark:border-neutral-800 dark:bg-[#0A0A0A]">
            <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
              Next: the official step
            </h3>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              This PDF is a Commonly-generated application letter to support your preparation — it is not an official portal submission. Always verify scheme eligibility, deadlines, and required annexures on the official notice before submitting.
            </p>
            <a
              href={form.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-950 px-4 py-2 text-sm font-medium text-neutral-950 hover:bg-neutral-100 dark:border-white dark:text-white dark:hover:bg-neutral-900"
            >
              <span>Visit National Scholarship Portal</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
