import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from 'pdf-lib';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileUp,
  Info,
  Pencil,
  Trash2,
} from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import { downloadBytes } from '../utils/pdfExport';
import { formatBytes, sanitizeInput, validateFileUpload } from '../utils/validation';

interface UploadPdfWorkflowProps {
  onSwitchToManualLetter: () => void;
}

interface ExtractedPdfField {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown' | 'optionlist' | 'radio' | 'unsupported';
  options?: string[];
  label: string;
  help: string;
  example?: string;
}

type UploadStage = 'upload' | 'list' | 'collect' | 'review' | 'export';

export function UploadPdfWorkflow({ onSwitchToManualLetter }: UploadPdfWorkflowProps) {
  const [stage, setStage] = useState<UploadStage>('upload');
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [rawPdfBytes, setRawPdfBytes] = useState<Uint8Array | null>(null);
  const [fields, setFields] = useState<ExtractedPdfField[]>([]);
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [stepIndex, setStepIndex] = useState(0);
  const [isInspecting, setIsInspecting] = useState(false);
  const [noFieldsReason, setNoFieldsReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [explainNote, setExplainNote] = useState<string | null>(null);
  const [confirmedTruth, setConfirmedTruth] = useState(false);
  const [filledPdfBytes, setFilledPdfBytes] = useState<Uint8Array | null>(null);
  const [isFilling, setIsFilling] = useState(false);
  const [deletedNotice, setDeletedNotice] = useState(false);

  const handleDeleteAll = () => {
    setStage('upload');
    setFileName('');
    setFileSize(0);
    setRawPdfBytes(null);
    setFields([]);
    setAnswers({});
    setStepIndex(0);
    setNoFieldsReason(null);
    setError(null);
    setExplainNote(null);
    setConfirmedTruth(false);
    setFilledPdfBytes(null);
    setDeletedNotice(true);
    window.setTimeout(() => setDeletedNotice(false), 3500);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const fileError = validateFileUpload(file, ['pdf']);
    if (fileError) {
      setError(fileError);
      return;
    }

    setError(null);
    setNoFieldsReason(null);
    setExplainNote(null);
    setIsInspecting(true);

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let pdfDoc: PDFDocument;
      try {
        pdfDoc = await PDFDocument.load(bytes);
      } catch {
        setNoFieldsReason(
          'This PDF is password-protected or uses unsupported encryption, so its fields cannot be inspected in the browser.'
        );
        setIsInspecting(false);
        return;
      }

      const form = pdfDoc.getForm();
      const rawFields = form.getFields();

      if (rawFields.length === 0) {
        setFileName(file.name);
        setFileSize(file.size);
        setNoFieldsReason(
          'This PDF has no fillable form fields (it appears to be a scanned image or flat PDF).'
        );
        setIsInspecting(false);
        return;
      }

      const extractedMeta = rawFields.map((field) => {
        const name = field.getName();
        if (field instanceof PDFTextField) {
          return { name, kind: 'text' as const };
        }
        if (field instanceof PDFCheckBox) {
          return { name, kind: 'checkbox' as const };
        }
        if (field instanceof PDFDropdown) {
          return { name, kind: 'dropdown' as const, options: field.getOptions() };
        }
        if (field instanceof PDFOptionList) {
          return { name, kind: 'optionlist' as const, options: field.getOptions() };
        }
        if (field instanceof PDFRadioGroup) {
          return { name, kind: 'radio' as const, options: field.getOptions() };
        }
        return { name, kind: 'unsupported' as const };
      });

      const editableFields = extractedMeta.filter((f) => f.kind !== 'unsupported');
      if (editableFields.length === 0) {
        setNoFieldsReason(
          'This PDF contains form fields, but none of them are standard fillable text, checkbox, or selection fields.'
        );
        setIsInspecting(false);
        return;
      }

      // Request plain-language explanations for field metadata only
      let explanationsMap = new Map<string, { label: string; help: string; example?: string }>();
      try {
        const response = await fetch(getApiUrl('/api/explain-pdf-fields'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: editableFields.map((f) => ({
              name: f.name,
              type: f.kind,
              options: f.options,
            })),
          }),
        });
        if (response.ok) {
          const data = (await response.json()) as {
            mode?: string;
            note?: string;
            explanations?: Array<{ name: string; label: string; help: string; example?: string }>;
          };
          if (data.note) setExplainNote(data.note);
          for (const item of data.explanations ?? []) {
            explanationsMap.set(item.name, item);
          }
        }
      } catch {
        setExplainNote('AI field explanation unavailable — showing readable field names.');
      }

      const hydrated: ExtractedPdfField[] = editableFields.map((f) => {
        const info = explanationsMap.get(f.name);
        const fallbackLabel = f.name.replace(/[_-]+/g, ' ').trim() || 'Form field';
        return {
          ...f,
          label: info?.label || fallbackLabel,
          help: info?.help || `Enter the value for ${fallbackLabel}.`,
          example: info?.example,
        };
      });

      const initialAnswers: Record<string, string | boolean> = {};
      for (const f of hydrated) {
        initialAnswers[f.name] = f.kind === 'checkbox' ? false : '';
      }

      setFileName(file.name);
      setFileSize(file.size);
      setRawPdfBytes(bytes);
      setFields(hydrated);
      setAnswers(initialAnswers);
      setStepIndex(0);
      setStage('list');
    } catch {
      setError('Could not read this PDF file. Please verify it is a valid PDF.');
    } finally {
      setIsInspecting(false);
    }
  };

  const currentField = fields[stepIndex];

  const handleFieldStepNext = (e: FormEvent) => {
    e.preventDefault();
    if (stepIndex < fields.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      setStage('review');
    }
  };

  const handleFillPdf = async () => {
    if (!rawPdfBytes || !confirmedTruth) return;
    setIsFilling(true);
    setError(null);

    try {
      const pdfDoc = await PDFDocument.load(rawPdfBytes);
      const form = pdfDoc.getForm();

      for (const f of fields) {
        const val = answers[f.name];
        if (f.kind === 'text') {
          const textVal = sanitizeInput(String(val ?? ''));
          if (textVal) {
            form.getTextField(f.name).setText(textVal);
          }
        } else if (f.kind === 'checkbox') {
          const box = form.getCheckBox(f.name);
          if (val === true) box.check();
          else box.uncheck();
        } else if (f.kind === 'dropdown') {
          const str = String(val ?? '');
          if (str) form.getDropdown(f.name).select(str);
        } else if (f.kind === 'optionlist') {
          const str = String(val ?? '');
          if (str) form.getOptionList(f.name).select(str);
        } else if (f.kind === 'radio') {
          const str = String(val ?? '');
          if (str) form.getRadioGroup(f.name).select(str);
        }
      }

      const saved = await pdfDoc.save();
      setFilledPdfBytes(saved);
      setStage('export');
    } catch {
      setError(
        'Some characters or field values could not be written into this PDF. Please check that entries use standard English/Latin characters.'
      );
    } finally {
      setIsFilling(false);
    }
  };

  const handleDownload = () => {
    if (!filledPdfBytes) return;
    const base = fileName.replace(/\.pdf$/i, '') || 'filled_form';
    downloadBytes(filledPdfBytes, `${base}_filled.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          PDF AcroForm inspector · Max 10 MB · Processed in your browser
        </p>
        {(fields.length > 0 || noFieldsReason) && (
          <button
            type="button"
            onClick={handleDeleteAll}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete my answers</span>
          </button>
        )}
      </div>

      {deletedNotice && (
        <div
          role="status"
          className="rounded-xl border border-neutral-950 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
        >
          Uploaded PDF and all answers have been cleared from memory.
        </div>
      )}

      {stage === 'upload' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">
              Upload a blank fillable PDF form
            </h2>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
              Commonly inspects the PDF in your browser, lists its fillable fields with plain-language guidance, collects your answers step by step, and lets you download the filled PDF.
            </p>
          </div>

          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-300">
            <strong>Consent notice:</strong> Your PDF file never leaves your browser. Only technical field names (never your personal answers) are sent to generate plain-language field explanations when AI help is active. Never upload documents requiring passwords, OTPs, PINs, or payment card details.
          </div>

          <label
            htmlFor="blank-pdf-upload"
            className="flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-400 bg-neutral-50 p-6 text-center transition-colors hover:border-neutral-950 hover:bg-white dark:border-neutral-700 dark:bg-[#0E0E0E] dark:hover:border-white dark:hover:bg-[#161616]"
          >
            <FileUp className="h-7 w-7 text-neutral-950 dark:text-white" aria-hidden="true" />
            <span className="mt-3 text-sm font-semibold text-neutral-950 dark:text-white">
              {isInspecting ? 'Reading PDF fields...' : 'Choose a PDF file (max 10 MB)'}
            </span>
            <span className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Only fillable AcroForm .pdf files are supported
            </span>
            <input
              id="blank-pdf-upload"
              type="file"
              accept="application/pdf,.pdf"
              disabled={isInspecting}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {noFieldsReason && (
            <div className="rounded-2xl border border-neutral-300 bg-neutral-50 p-6 space-y-4 dark:border-neutral-700 dark:bg-[#0A0A0A]">
              <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
                No fillable fields found{fileName ? ` in "${fileName}"` : ''}
              </h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">{noFieldsReason}</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onSwitchToManualLetter}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
                >
                  <span>Create a manual letter instead</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  className="min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
                >
                  Try another PDF
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {stage === 'list' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="space-y-1">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {fileName} · {formatBytes(fileSize)} · {fields.length} fillable fields detected
            </p>
            <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">
              Fields in this PDF
            </h2>
          </div>

          {explainNote && (
            <div className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{explainNote}</span>
            </div>
          )}

          <ol className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
            {fields.map((f, idx) => (
              <li key={f.name} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                    <span className="font-mono text-xs tabular-nums text-neutral-400 mr-2">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    {f.label}
                  </p>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">{f.kind}</span>
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{f.help}</p>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setStage('collect')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
            >
              <span>Start filling fields</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {stage === 'collect' && currentField && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="font-mono text-xs font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
            Field {stepIndex + 1} of {fields.length} · Technical name: {currentField.name}
          </p>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div
              className="h-full bg-neutral-950 transition-all duration-200 dark:bg-white"
              style={{ width: `${((stepIndex + 1) / fields.length) * 100}%` }}
            />
          </div>

          <form onSubmit={handleFieldStepNext} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`pdf-field-${currentField.name}`}
                className="block text-xl font-bold text-neutral-950 dark:text-white"
              >
                {currentField.label}
              </label>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">{currentField.help}</p>
            </div>

            {currentField.kind === 'checkbox' ? (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800">
                <input
                  id={`pdf-field-${currentField.name}`}
                  type="checkbox"
                  checked={Boolean(answers[currentField.name])}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [currentField.name]: e.target.checked }))
                  }
                  className="h-5 w-5 accent-neutral-950 dark:accent-white"
                />
                <span className="text-sm font-medium text-neutral-950 dark:text-white">
                  Check this box
                </span>
              </label>
            ) : (currentField.kind === 'dropdown' ||
                currentField.kind === 'optionlist' ||
                currentField.kind === 'radio') &&
              currentField.options &&
              currentField.options.length > 0 ? (
              <select
                id={`pdf-field-${currentField.name}`}
                value={String(answers[currentField.name] ?? '')}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentField.name]: e.target.value }))
                }
                className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
              >
                <option value="">Leave unselected</option>
                {currentField.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={`pdf-field-${currentField.name}`}
                type="text"
                placeholder={currentField.example ? `e.g. ${currentField.example}` : 'Enter value...'}
                value={String(answers[currentField.name] ?? '')}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [currentField.name]: e.target.value }))
                }
                className="min-h-[48px] w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  if (stepIndex > 0) setStepIndex((prev) => prev - 1);
                  else setStage('list');
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
              >
                <span>{stepIndex === fields.length - 1 ? 'Review answers' : 'Next field'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      )}

      {stage === 'review' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div>
            <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">
              Review entries for {fileName}
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Verify every field before generating the filled PDF.
            </p>
          </div>

          <dl className="divide-y divide-neutral-100 border-y border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
            {fields.map((f, idx) => (
              <div key={f.name} className="flex items-start justify-between gap-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <dt className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    {f.label}
                  </dt>
                  <dd className="mt-1 break-words text-sm font-medium text-neutral-950 dark:text-white">
                    {f.kind === 'checkbox'
                      ? answers[f.name]
                        ? 'Checked'
                        : 'Unchecked'
                      : String(answers[f.name] ?? '').trim() || 'Left blank'}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStepIndex(idx);
                    setStage('collect');
                  }}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>
            ))}
          </dl>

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

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!confirmedTruth || isFilling}
              onClick={handleFillPdf}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-neutral-950"
            >
              <span>{isFilling ? 'Filling PDF...' : 'Fill & Create PDF'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {stage === 'export' && (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
            <div>
              <h2 className="text-2xl font-bold text-neutral-950 dark:text-white">
                Filled PDF ready to download
              </h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                Open the downloaded file in your PDF viewer to verify every field before submitting to the relevant authority.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download filled PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setStage('review')}
              className="min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
            >
              Edit answers
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
