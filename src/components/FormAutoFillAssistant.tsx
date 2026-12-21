import { useRef, useState } from 'react';
import { PDFDocument, PDFCheckBox, PDFDropdown, PDFTextField } from 'pdf-lib';
import {
  Check,
  Copy,
  Download,
  FileUp,
  Loader2,
  ShieldAlert,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import { downloadBytes, generateA4TextPdf, UnsupportedCharacterError } from '../utils/pdfExport';

const PROFILE_STORAGE_KEY = 'commonly_autofill_profile_v1';

interface SavedProfile {
  fullName: string;
  email: string;
  phone: string;
  dob: string;
  city: string;
  address: string;
  organization: string;
  roleOrCourse: string;
  educationOrBackground: string;
  bioOrPurpose: string;
  websiteOrPortfolio: string;
  taxOrGst: string;
}

const EMPTY_PROFILE: SavedProfile = {
  fullName: '',
  email: '',
  phone: '',
  dob: '',
  city: '',
  address: '',
  organization: '',
  roleOrCourse: '',
  educationOrBackground: '',
  bioOrPurpose: '',
  websiteOrPortfolio: '',
  taxOrGst: '',
};

interface FilledFieldItem {
  name: string;
  value: string;
  reason: string;
  status: 'filled' | 'needs_review' | 'sensitive';
}

const FORM_PRESETS: Array<{ label: string; goal: string; fields: string }> = [
  {
    label: 'Scholarship Form',
    goal: 'Applying for a merit-based Post Matric Scholarship to support my tuition and books.',
    fields: [
      'Full Name',
      'Email Address',
      'Mobile Number',
      'Date of Birth',
      'College / Institution Name',
      'Course and Year',
      'Residential Address',
      'Academic Background / Score',
      'Reason for Applying',
      'Bank Account Number',
      'Aadhaar Number',
    ].join('\n'),
  },
  {
    label: 'Internship Application',
    goal: 'Applying for a Software Engineering Internship focused on frontend and API development.',
    fields: [
      'Full Name',
      'Email',
      'Phone Number',
      'City',
      'University / Organization',
      'Degree / Role',
      'Portfolio / GitHub URL',
      'Skills & Experience Summary',
      'Why are you applying?',
      'Submission Date',
    ].join('\n'),
  },
  {
    label: 'Vendor Onboarding (Tech)',
    goal: 'Registering our software company as an approved IT services vendor for a client engagement.',
    fields: [
      'Company / Organization Name',
      'Primary Contact Name',
      'Business Email',
      'Business Phone',
      'Registered Office Address',
      'City',
      'Company Website',
      'GST / Tax ID',
      'Brief Summary of Services',
      'Bank Routing / IFSC',
      'Authorized Signature',
    ].join('\n'),
  },
  {
    label: 'Client Project Intake',
    goal: 'Submitting project requirements for a new web application build.',
    fields: [
      'Contact Name',
      'Email Address',
      'Phone',
      'Company Name',
      'Role / Title',
      'Website',
      'Project Objective / Message',
      'Date',
    ].join('\n'),
  },
];

function loadSavedProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return EMPTY_PROFILE;
    const parsed = JSON.parse(raw) as Partial<SavedProfile>;
    return { ...EMPTY_PROFILE, ...parsed };
  } catch {
    return EMPTY_PROFILE;
  }
}

export function FormAutoFillAssistant() {
  const [profile, setProfile] = useState<SavedProfile>(loadSavedProfile);
  const [profileSavedNotice, setProfileSavedNotice] = useState('');
  const [fieldsText, setFieldsText] = useState(FORM_PRESETS[0].fields);
  const [goalNote, setGoalNote] = useState(FORM_PRESETS[0].goal);
  const [results, setResults] = useState<FilledFieldItem[]>([]);
  const [modeUsed, setModeUsed] = useState<'ai' | 'fallback' | null>(null);
  const [modeNote, setModeNote] = useState('');
  const [isFilling, setIsFilling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  // Optional fillable PDF state
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfName, setPdfName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateProfileField = (key: keyof SavedProfile, value: string) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
    if (profileSavedNotice) setProfileSavedNotice('');
  };

  const handleSaveProfile = () => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
      setProfileSavedNotice('Saved in this browser only.');
    } catch {
      setProfileSavedNotice('Could not save profile in browser storage.');
    }
  };

  const handleClearProfile = () => {
    setProfile(EMPTY_PROFILE);
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setProfileSavedNotice('Saved profile cleared.');
  };

  const parseFieldLines = (raw: string): string[] => {
    const parts = raw
      .split(/\r?\n|,/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').replace(/[:*]+$/, '').trim())
      .filter((line) => line.length >= 2);
    return Array.from(new Set(parts)).slice(0, 60);
  };

  const runAutoFill = async (fieldList: string[]) => {
    if (fieldList.length === 0) {
      setError('Please paste at least one form field label or upload a fillable PDF.');
      return;
    }

    setError(null);
    setIsFilling(true);
    try {
      const response = await fetch(getApiUrl('/api/auto-fill-form'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: fieldList, profile, goalNote }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not auto-fill form fields.');
      }

      setResults(Array.isArray(data.results) ? data.results : []);
      setModeUsed(data.mode === 'ai' ? 'ai' : 'fallback');
      setModeNote(typeof data.note === 'string' ? data.note : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong while auto-filling.');
    } finally {
      setIsFilling(false);
    }
  };

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please upload a valid .pdf file.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('Please upload a PDF smaller than 12 MB.');
      return;
    }

    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const form = doc.getForm();
      const pdfFields = form.getFields().map((f) => f.getName()).filter(Boolean);

      if (pdfFields.length === 0) {
        setError('This PDF has no fillable form fields. Paste the visible field labels in the text box instead.');
        setPdfBytes(null);
        setPdfName(null);
        return;
      }

      setPdfBytes(buf);
      setPdfName(file.name);
      setFieldsText(pdfFields.join('\n'));
      await runAutoFill(pdfFields);
    } catch {
      setError('Could not read that PDF. Make sure it is not password-protected.');
    }
  };

  const updateResultValue = (idx: number, nextValue: string) => {
    setResults((prev) => prev.map((item, i) => (i === idx ? { ...item, value: nextValue } : item)));
  };

  const handleCopyOne = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAll = async () => {
    const out = results
      .map((r) => `${r.name}: ${r.status === 'sensitive' ? '[LEAVE BLANK — FILL ON OFFICIAL PORTAL]' : r.value || '[Not filled]'}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(out);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadFilledSheet = async () => {
    if (results.length === 0) return;
    setError(null);
    try {
      const bodyText = [
        goalNote ? `Purpose: ${goalNote}` : '',
        `Date: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}`,
        '',
        ...results.map((r) => {
          const answer =
            r.status === 'sensitive'
              ? '[LEAVE BLANK - enter directly on official portal]'
              : r.value.trim() || '[Pending]';
          return `${r.name}\n  ${answer}`;
        }),
      ]
        .filter((line) => line !== undefined)
        .join('\n');

      const bytes = await generateA4TextPdf({
        headerLabel: 'COMMONLY — Form Auto-Fill Assistant',
        title: 'Prepared Form Answers (Review Before Submitting)',
        bodyText,
        footerNote: 'Prepared in your browser. Verify every answer before official submission.',
      });
      downloadBytes(bytes, 'commonly-filled-form-sheet.pdf');
    } catch (err) {
      if (err instanceof UnsupportedCharacterError) {
        setError(err.message);
      } else {
        setError('Could not generate the PDF summary sheet.');
      }
    }
  };

  const handleDownloadFilledPdf = async () => {
    if (!pdfBytes) return;
    setError(null);
    try {
      const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const form = doc.getForm();

      for (const item of results) {
        if (item.status === 'sensitive' || !item.value.trim()) continue;
        try {
          const field = form.getField(item.name);
          if (field instanceof PDFTextField) {
            field.setText(item.value.trim());
          } else if (field instanceof PDFCheckBox) {
            if (/^(yes|true|1|checked|on)$/i.test(item.value.trim())) field.check();
            else field.uncheck();
          } else if (field instanceof PDFDropdown) {
            const opts = field.getOptions();
            const match = opts.find((o) => o.toLowerCase() === item.value.trim().toLowerCase());
            if (match) field.select(match);
          }
        } catch {
          // skip mismatched field types safely
        }
      }

      const out = await doc.save();
      const baseName = (pdfName || 'form.pdf').replace(/\.pdf$/i, '');
      downloadBytes(out, `${baseName}-filled.pdf`);
    } catch {
      setError('Could not write values back into the uploaded PDF. Download the A4 answer sheet instead.');
    }
  };

  const filledCount = results.filter((r) => r.status !== 'sensitive' && r.value.trim()).length;
  const sensitiveCount = results.filter((r) => r.status === 'sensitive').length;
  const reviewCount = results.filter((r) => r.status === 'needs_review').length;

  return (
    <div className="space-y-8">
      {/* Step 1: Reusable Non-Sensitive Profile */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-neutral-950 dark:text-white">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-lg font-bold">01. Your reusable details</h2>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Saved locally in this browser so the assistant can fill forms on your behalf. Never enter passwords, OTPs, PINs, or card numbers.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveProfile}
              className="min-h-[40px] rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Save profile locally
            </button>
            <button
              type="button"
              onClick={handleClearProfile}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 whitespace-nowrap hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {profileSavedNotice && (
          <p className="mt-3 text-xs font-medium text-neutral-700 dark:text-neutral-300" role="status">
            {profileSavedNotice}
          </p>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ['fullName', 'Full name', 'text', 'e.g. Aarav Sharma'],
              ['email', 'Email address', 'email', 'e.g. aarav@example.com'],
              ['phone', 'Phone / Mobile', 'tel', 'e.g. +91 98765 43210'],
              ['dob', 'Date of birth', 'date', ''],
              ['organization', 'College or company', 'text', 'e.g. Acme Software Pvt Ltd'],
              ['roleOrCourse', 'Role, title, or course', 'text', 'e.g. B.Sc. 2nd Year / Founder'],
              ['city', 'City & state', 'text', 'e.g. Bengaluru, Karnataka'],
              ['websiteOrPortfolio', 'Website / GitHub / LinkedIn', 'text', 'e.g. https://github.com/name'],
              ['taxOrGst', 'Business GST / Tax ID (optional)', 'text', 'Only if needed for vendor forms'],
            ] as Array<[keyof SavedProfile, string, string, string]>
          ).map(([key, label, type, placeholder]) => (
            <label key={key} className="block space-y-1.5">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
              <input
                type={type}
                value={profile[key]}
                onChange={(e) => updateProfileField(key, e.target.value)}
                placeholder={placeholder}
                className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:placeholder:text-neutral-500 dark:focus:border-white"
              />
            </label>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Street / office address
            </span>
            <input
              type="text"
              value={profile.address}
              onChange={(e) => updateProfileField('address', e.target.value)}
              placeholder="House/Office no., street, area, PIN code"
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:placeholder:text-neutral-500 dark:focus:border-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Education, skills, or company services summary
            </span>
            <input
              type="text"
              value={profile.educationOrBackground}
              onChange={(e) => updateProfileField('educationOrBackground', e.target.value)}
              placeholder="e.g. React, TypeScript, Node.js — 2 years building web tools"
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:placeholder:text-neutral-500 dark:focus:border-white"
            />
          </label>
        </div>
      </section>

      {/* Step 2: Provide Form Fields or Upload PDF */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
              02. Paste the form fields or upload a fillable PDF
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              One field label per line, or pick a ready template below. Upload a fillable PDF to export a completed copy directly.
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-neutral-950 bg-white px-4 py-2 text-xs font-semibold text-neutral-950 whitespace-nowrap hover:bg-neutral-50 dark:border-white dark:bg-[#0B0B0B] dark:text-white dark:hover:bg-neutral-900"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>{pdfName ? `Loaded: ${pdfName}` : 'Upload fillable PDF'}</span>
            </button>
          </div>
        </div>

        {/* Preset switcher */}
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Sample form templates">
          {FORM_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setFieldsText(preset.fields);
                setGoalNote(preset.goal);
                setPdfBytes(null);
                setPdfName(null);
                setError(null);
              }}
              className="min-h-[38px] rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-800 whitespace-nowrap hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-neutral-200 dark:hover:border-white"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-5">
          <label className="block space-y-1.5 lg:col-span-3">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Form field labels (one per line)
            </span>
            <textarea
              rows={8}
              value={fieldsText}
              onChange={(e) => setFieldsText(e.target.value)}
              placeholder={'Full Name\nEmail Address\nPhone Number\nReason for Applying'}
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
            />
          </label>
          <div className="flex flex-col justify-between gap-4 lg:col-span-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                What is this form for? (helps draft written answers)
              </span>
              <textarea
                rows={5}
                value={goalNote}
                onChange={(e) => setGoalNote(e.target.value)}
                placeholder="e.g. Applying for a summer software internship or registering as an IT vendor."
                className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
              />
            </label>

            <button
              type="button"
              disabled={isFilling}
              onClick={() => void runAutoFill(parseFieldLines(fieldsText))}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-wait disabled:opacity-70 dark:bg-[#E11D48] dark:hover:bg-[#BE123C]"
            >
              {isFilling ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Wand2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isFilling ? 'Drafting answers...' : 'Auto-fill form on my behalf'}</span>
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-sm font-medium text-[#DC2626] dark:text-[#FB7185]">
            {error}
          </p>
        )}
      </section>

      {/* Step 3 & 4: Review, Edit, Copy & Download */}
      {results.length > 0 && (
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                03. Review, edit, and download
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 tabular-nums">
                {filledCount} drafted · {reviewCount} need your check · {sensitiveCount} protected blank
                {modeUsed ? ` · ${modeUsed === 'ai' ? 'AI assisted' : 'Local profile matching'}` : ''}
              </p>
              {modeNote && (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{modeNote}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyAll()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3.5 py-2 text-xs font-semibold text-neutral-900 whitespace-nowrap hover:border-neutral-950 dark:border-neutral-800 dark:text-white dark:hover:border-white"
              >
                {copiedAll ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{copiedAll ? 'Copied all' : 'Copy all'}</span>
              </button>

              {pdfBytes && (
                <button
                  type="button"
                  onClick={() => void handleDownloadFilledPdf()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download filled PDF</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleDownloadFilledSheet()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#1E40AF] dark:bg-[#E11D48] dark:hover:bg-[#BE123C]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download A4 sheet</span>
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
            {results.map((item, idx) => {
              const isSensitive = item.status === 'sensitive';
              return (
                <div key={`${item.name}-${idx}`} className="py-4 grid gap-3 md:grid-cols-12 md:items-start">
                  <div className="md:col-span-4 space-y-1">
                    <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                      {item.name}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {isSensitive
                        ? 'Protected — leave blank here'
                        : item.status === 'filled'
                          ? 'Ready from profile'
                          : 'Please review'}
                    </p>
                  </div>

                  <div className="md:col-span-7 space-y-1.5">
                    {isSensitive ? (
                      <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/5 px-3 py-2.5 text-xs text-[#991B1B] dark:border-[#FB7185]/40 dark:bg-[#FB7185]/10 dark:text-[#FECDD3]">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.reason}</span>
                      </div>
                    ) : (
                      <>
                        {item.value.length > 72 ? (
                          <textarea
                            rows={3}
                            value={item.value}
                            onChange={(e) => updateResultValue(idx, e.target.value)}
                            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
                          />
                        ) : (
                          <input
                            type="text"
                            value={item.value}
                            onChange={(e) => updateResultValue(idx, e.target.value)}
                            placeholder="Enter value..."
                            className="min-h-[40px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
                          />
                        )}
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">{item.reason}</p>
                      </>
                    )}
                  </div>

                  <div className="md:col-span-1 flex md:justify-end">
                    {!isSensitive && (
                      <button
                        type="button"
                        disabled={!item.value.trim()}
                        onClick={() => void handleCopyOne(idx, item.value)}
                        aria-label={`Copy value for ${item.name}`}
                        title="Copy answer"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-neutral-200 text-neutral-700 hover:border-neutral-950 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white"
                      >
                        {copiedIdx === idx ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
