import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  downloadBytes,
  generateA4TextPdf,
  generateResumeA4Pdf,
  UnsupportedCharacterError,
  type ResumeSectionEntry,
} from '../utils/pdfExport';

interface DocumentsPageProps {
  initialTab?: string;
  prefill?: Record<string, string>;
}

type DocTab = 'application' | 'cover' | 'resume';

export function DocumentsPage({ initialTab, prefill }: DocumentsPageProps) {
  const [tab, setTab] = useState<DocTab>(() => {
    if (initialTab === 'cover' || initialTab === 'resume' || initialTab === 'application') {
      return initialTab;
    }
    return 'application';
  });

  useEffect(() => {
    if (initialTab === 'cover' || initialTab === 'resume' || initialTab === 'application') {
      setTab(initialTab);
    }
  }, [initialTab]);

  // Application Letter state
  const [appSenderName, setAppSenderName] = useState('');
  const [appSenderContact, setAppSenderContact] = useState('');
  const [appRecipient, setAppRecipient] = useState(() => prefill?.recipient ?? '');
  const [appSubject, setAppSubject] = useState(() => prefill?.subject ?? '');
  const [appBody, setAppBody] = useState('');

  // Cover Letter state
  const [covName, setCovName] = useState('');
  const [covContact, setCovContact] = useState('');
  const [covRole, setCovRole] = useState(() => prefill?.roleTitle ?? '');
  const [covCompany, setCovCompany] = useState(() => prefill?.companyName ?? '');
  const [covOpening, setCovOpening] = useState('');
  const [covExperience, setCovExperience] = useState('');
  const [covClosing, setCovClosing] = useState(
    'Thank you for your time and consideration. I welcome the opportunity to discuss how my skills align with your team.'
  );

  // Resume state
  const [resName, setResName] = useState('');
  const [resHeadline, setResHeadline] = useState(() => prefill?.targetRole ?? '');
  const [resEmail, setResEmail] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resLocation, setResLocation] = useState('');
  const [resSummary, setResSummary] = useState('');
  const [resSkills, setResSkills] = useState('');
  const [resExperience, setResExperience] = useState<ResumeSectionEntry[]>([
    { heading: '', subheading: '', period: '', details: '' },
  ]);
  const [resEducation, setResEducation] = useState<ResumeSectionEntry[]>([
    { heading: '', subheading: '', period: '', details: '' },
  ]);

  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [clearedNotice, setClearedNotice] = useState(false);

  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const applicationPreview = useMemo(() => {
    return [
      appSenderName || '[Your Name]',
      appSenderContact || '[Email / Mobile / Address]',
      '',
      `Date: ${today}`,
      '',
      'To,',
      appRecipient || '[Recipient / Office]',
      '',
      `Subject: ${appSubject || '[Subject of your application]'}`,
      '',
      'Respected Sir / Madam,',
      '',
      appBody || '[Write the main reason and supporting details of your application here.]',
      '',
      'Thank you for your time and consideration.',
      '',
      'Yours sincerely,',
      appSenderName || '[Your Name]',
    ].join('\n');
  }, [appSenderName, appSenderContact, appRecipient, appSubject, appBody, today]);

  const coverPreview = useMemo(() => {
    return [
      covName || '[Your Name]',
      covContact || '[Email · Mobile · City]',
      '',
      `Date: ${today}`,
      '',
      'To the Hiring Team,',
      covCompany || '[Company / Organization]',
      '',
      `Application for ${covRole || '[Role or Internship Title]'}`,
      '',
      'Dear Hiring Manager,',
      '',
      covOpening ||
        `I am writing to express my interest in the ${covRole || '[Role]'} position at ${covCompany || '[Company]'}.`,
      '',
      covExperience ||
        '[Describe relevant coursework, projects, or practical experience that shows you can contribute.]',
      '',
      covClosing,
      '',
      'Sincerely,',
      covName || '[Your Name]',
    ].join('\n');
  }, [covName, covContact, covCompany, covRole, covOpening, covExperience, covClosing, today]);

  const handleDeleteAll = () => {
    setAppSenderName('');
    setAppSenderContact('');
    setAppRecipient('');
    setAppSubject('');
    setAppBody('');
    setCovName('');
    setCovContact('');
    setCovRole('');
    setCovCompany('');
    setCovOpening('');
    setCovExperience('');
    setResName('');
    setResHeadline('');
    setResEmail('');
    setResPhone('');
    setResLocation('');
    setResSummary('');
    setResSkills('');
    setResExperience([{ heading: '', subheading: '', period: '', details: '' }]);
    setResEducation([{ heading: '', subheading: '', period: '', details: '' }]);
    setExportError(null);
    setClearedNotice(true);
    window.setTimeout(() => setClearedNotice(false), 3000);
  };

  const handleDownloadCurrentPdf = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      if (tab === 'application') {
        if (!appSenderName.trim() || !appRecipient.trim() || !appSubject.trim() || !appBody.trim()) {
          setExportError('Please complete your name, recipient, subject, and letter body before downloading.');
          setIsExporting(false);
          return;
        }
        const bytes = await generateA4TextPdf({
          title: appSubject.trim(),
          bodyText: applicationPreview,
          footerNote: 'Prepared with Commonly',
        });
        downloadBytes(bytes, 'application_letter.pdf');
      } else if (tab === 'cover') {
        if (!covName.trim() || !covRole.trim() || !covCompany.trim()) {
          setExportError('Please complete your name, target role, and company before downloading.');
          setIsExporting(false);
          return;
        }
        const bytes = await generateA4TextPdf({
          title: `Cover Letter — ${covRole.trim()}`,
          bodyText: coverPreview,
          footerNote: 'Prepared with Commonly',
        });
        downloadBytes(bytes, 'cover_letter.pdf');
      } else {
        if (!resName.trim()) {
          setExportError('Please enter your full name before downloading your resume.');
          setIsExporting(false);
          return;
        }
        const bytes = await generateResumeA4Pdf({
          fullName: resName.trim(),
          headline: resHeadline.trim(),
          email: resEmail.trim(),
          phone: resPhone.trim(),
          location: resLocation.trim(),
          summary: resSummary.trim(),
          experience: resExperience,
          education: resEducation,
          skills: resSkills.trim(),
        });
        downloadBytes(bytes, `${resName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'resume'}.pdf`);
      }
    } catch (err) {
      if (err instanceof UnsupportedCharacterError) {
        setExportError(err.message);
      } else {
        setExportError('Failed to generate PDF. Please review your text and try again.');
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
            DOCUMENTS
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
            Letters and resumes ready for A4 PDF
          </h1>
          <p className="text-base text-neutral-600 dark:text-neutral-300">
            Edit directly with live preview and export clean monochrome A4 PDFs in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDeleteAll}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Delete my answers</span>
        </button>
      </div>

      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-200">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
        <p>
          All document drafts stay in browser memory only and are rendered to PDF directly on your device.
        </p>
      </div>

      {clearedNotice && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-neutral-950 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
        >
          Document fields cleared from memory.
        </div>
      )}

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800" role="tablist">
        {[
          { id: 'application' as DocTab, label: 'Application Letter' },
          { id: 'cover' as DocTab, label: 'Cover Letter' },
          { id: 'resume' as DocTab, label: 'Resume Builder' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setExportError(null);
            }}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              tab === item.id
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {/* Left: Form Editor */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
          {tab === 'application' && (
            <>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Application Letter Details
              </h2>
              <div className="space-y-1.5">
                <label htmlFor="app-name" className="block text-sm font-medium">
                  Your full name
                </label>
                <input
                  id="app-name"
                  type="text"
                  value={appSenderName}
                  onChange={(e) => setAppSenderName(e.target.value)}
                  placeholder="e.g. Priya Nair"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="app-contact" className="block text-sm font-medium">
                  Your contact details
                </label>
                <input
                  id="app-contact"
                  type="text"
                  value={appSenderContact}
                  onChange={(e) => setAppSenderContact(e.target.value)}
                  placeholder="e.g. Roll No. 24 · priya@example.com · 9876543210"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="app-recipient" className="block text-sm font-medium">
                  Addressed to
                </label>
                <input
                  id="app-recipient"
                  type="text"
                  value={appRecipient}
                  onChange={(e) => setAppRecipient(e.target.value)}
                  placeholder="e.g. The Principal, St. Xavier's College"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="app-subject" className="block text-sm font-medium">
                  Subject
                </label>
                <input
                  id="app-subject"
                  type="text"
                  value={appSubject}
                  onChange={(e) => setAppSubject(e.target.value)}
                  placeholder="e.g. Request for Bonafide Student Certificate"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="app-body" className="block text-sm font-medium">
                  Letter body
                </label>
                <textarea
                  id="app-body"
                  rows={6}
                  value={appBody}
                  onChange={(e) => setAppBody(e.target.value)}
                  placeholder="Explain clearly what you are requesting, relevant dates, and any attached documents..."
                  className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </>
          )}

          {tab === 'cover' && (
            <>
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Cover Letter Details
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="cov-name" className="block text-sm font-medium">
                    Full name
                  </label>
                  <input
                    id="cov-name"
                    type="text"
                    value={covName}
                    onChange={(e) => setCovName(e.target.value)}
                    placeholder="e.g. Rohan Verma"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cov-contact" className="block text-sm font-medium">
                    Contact line
                  </label>
                  <input
                    id="cov-contact"
                    type="text"
                    value={covContact}
                    onChange={(e) => setCovContact(e.target.value)}
                    placeholder="email@example.com · City"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="cov-role" className="block text-sm font-medium">
                    Role / internship title
                  </label>
                  <input
                    id="cov-role"
                    type="text"
                    value={covRole}
                    onChange={(e) => setCovRole(e.target.value)}
                    placeholder="e.g. Product Design Intern"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="cov-company" className="block text-sm font-medium">
                    Company / organisation
                  </label>
                  <input
                    id="cov-company"
                    type="text"
                    value={covCompany}
                    onChange={(e) => setCovCompany(e.target.value)}
                    placeholder="e.g. Northstar Labs"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cov-opening" className="block text-sm font-medium">
                  Opening paragraph
                </label>
                <textarea
                  id="cov-opening"
                  rows={3}
                  value={covOpening}
                  onChange={(e) => setCovOpening(e.target.value)}
                  placeholder="Why are you interested in this role and company?"
                  className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cov-exp" className="block text-sm font-medium">
                  Relevant skills & projects
                </label>
                <textarea
                  id="cov-exp"
                  rows={4}
                  value={covExperience}
                  onChange={(e) => setCovExperience(e.target.value)}
                  placeholder="Share 1–2 concrete projects, internships, or skills that prove your fit..."
                  className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cov-close" className="block text-sm font-medium">
                  Closing paragraph
                </label>
                <textarea
                  id="cov-close"
                  rows={2}
                  value={covClosing}
                  onChange={(e) => setCovClosing(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </>
          )}

          {tab === 'resume' && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Resume Builder
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="res-name" className="block text-xs font-medium">
                    Full name
                  </label>
                  <input
                    id="res-name"
                    type="text"
                    value={resName}
                    onChange={(e) => setResName(e.target.value)}
                    placeholder="e.g. Ananya Rao"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="res-headline" className="block text-xs font-medium">
                    Target role / headline
                  </label>
                  <input
                    id="res-headline"
                    type="text"
                    value={resHeadline}
                    onChange={(e) => setResHeadline(e.target.value)}
                    placeholder="e.g. Software Engineering Intern"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="res-email" className="block text-xs font-medium">
                    Email
                  </label>
                  <input
                    id="res-email"
                    type="email"
                    value={resEmail}
                    onChange={(e) => setResEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="res-phone" className="block text-xs font-medium">
                    Phone
                  </label>
                  <input
                    id="res-phone"
                    type="tel"
                    value={resPhone}
                    onChange={(e) => setResPhone(e.target.value)}
                    placeholder="9876543210"
                    className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="res-location" className="block text-xs font-medium">
                  City / Location
                </label>
                <input
                  id="res-location"
                  type="text"
                  value={resLocation}
                  onChange={(e) => setResLocation(e.target.value)}
                  placeholder="Bengaluru, India"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="res-summary" className="block text-xs font-medium">
                  Profile summary
                </label>
                <textarea
                  id="res-summary"
                  rows={3}
                  value={resSummary}
                  onChange={(e) => setResSummary(e.target.value)}
                  placeholder="2–3 concise sentences about your background and focus..."
                  className="w-full rounded-xl border border-neutral-300 bg-white p-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>

              {/* Experience / Projects */}
              <div className="space-y-3 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Experience & Projects</p>
                  <button
                    type="button"
                    onClick={() =>
                      setResExperience((prev) => [
                        ...prev,
                        { heading: '', subheading: '', period: '', details: '' },
                      ])
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-neutral-300 px-2.5 text-xs font-medium dark:border-neutral-700"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add entry</span>
                  </button>
                </div>

                {resExperience.map((item, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        aria-label={`Experience ${idx + 1} title`}
                        placeholder="Role or project title"
                        value={item.heading}
                        onChange={(e) =>
                          setResExperience((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, heading: e.target.value } : x))
                          )
                        }
                        className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      />
                      <input
                        type="text"
                        aria-label={`Experience ${idx + 1} period`}
                        placeholder="Period (e.g. May–Jul 2026)"
                        value={item.period}
                        onChange={(e) =>
                          setResExperience((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x))
                          )
                        }
                        className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`Experience ${idx + 1} organisation`}
                      placeholder="Organization or tech stack"
                      value={item.subheading}
                      onChange={(e) =>
                        setResExperience((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, subheading: e.target.value } : x))
                        )
                      }
                      className="min-h-[40px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                    <textarea
                      rows={2}
                      aria-label={`Experience ${idx + 1} details`}
                      placeholder="Key outcomes or responsibilities..."
                      value={item.details}
                      onChange={(e) =>
                        setResExperience((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, details: e.target.value } : x))
                        )
                      }
                      className="w-full rounded-lg border border-neutral-300 bg-white p-2.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                  </div>
                ))}
              </div>

              {/* Education */}
              <div className="space-y-3 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Education</p>
                  <button
                    type="button"
                    onClick={() =>
                      setResEducation((prev) => [
                        ...prev,
                        { heading: '', subheading: '', period: '', details: '' },
                      ])
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-neutral-300 px-2.5 text-xs font-medium dark:border-neutral-700"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add education</span>
                  </button>
                </div>

                {resEducation.map((item, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        aria-label={`Education ${idx + 1} degree`}
                        placeholder="Degree / Class (e.g. B.Tech CSE)"
                        value={item.heading}
                        onChange={(e) =>
                          setResEducation((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, heading: e.target.value } : x))
                          )
                        }
                        className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      />
                      <input
                        type="text"
                        aria-label={`Education ${idx + 1} years`}
                        placeholder="Years (e.g. 2023–2027)"
                        value={item.period}
                        onChange={(e) =>
                          setResEducation((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x))
                          )
                        }
                        className="min-h-[40px] rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`Education ${idx + 1} institution`}
                      placeholder="School / College / University"
                      value={item.subheading}
                      onChange={(e) =>
                        setResEducation((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, subheading: e.target.value } : x))
                        )
                      }
                      className="min-h-[40px] w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-1">
                <label htmlFor="res-skills" className="block text-xs font-medium">
                  Skills (comma separated)
                </label>
                <input
                  id="res-skills"
                  type="text"
                  value={resSkills}
                  onChange={(e) => setResSkills(e.target.value)}
                  placeholder="TypeScript, React, Python, SQL, Technical Writing"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: Live A4 Preview + Download */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Live A4 preview
            </p>

            {tab === 'application' && (
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                {applicationPreview}
              </pre>
            )}

            {tab === 'cover' && (
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                {coverPreview}
              </pre>
            )}

            {tab === 'resume' && (
              <div className="mt-4 space-y-5 text-sm text-neutral-900 dark:text-neutral-100">
                <div className="border-b border-neutral-950 pb-3 dark:border-neutral-300">
                  <p className="text-xl font-bold text-neutral-950 dark:text-white">
                    {resName || 'Your Full Name'}
                  </p>
                  {resHeadline && (
                    <p className="text-sm text-neutral-700 dark:text-neutral-300">{resHeadline}</p>
                  )}
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {[resEmail, resPhone, resLocation].filter(Boolean).join(' · ') ||
                      'email@example.com · Phone · City'}
                  </p>
                </div>

                {resSummary.trim() && (
                  <div>
                    <p className="text-xs font-bold tracking-wider uppercase text-neutral-500">
                      Profile
                    </p>
                    <p className="mt-1 leading-relaxed">{resSummary}</p>
                  </div>
                )}

                {resExperience.some((e) => e.heading || e.subheading || e.details) && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold tracking-wider uppercase text-neutral-500">
                      Experience & Projects
                    </p>
                    {resExperience
                      .filter((e) => e.heading || e.subheading || e.details)
                      .map((e, i) => (
                        <div key={i}>
                          <div className="flex justify-between gap-2 font-semibold">
                            <span>{e.heading}</span>
                            <span className="font-mono text-xs font-normal tabular-nums text-neutral-500">
                              {e.period}
                            </span>
                          </div>
                          {e.subheading && (
                            <p className="text-xs text-neutral-600 dark:text-neutral-400">
                              {e.subheading}
                            </p>
                          )}
                          {e.details && <p className="mt-1 text-xs leading-relaxed">{e.details}</p>}
                        </div>
                      ))}
                  </div>
                )}

                {resEducation.some((e) => e.heading || e.subheading) && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold tracking-wider uppercase text-neutral-500">
                      Education
                    </p>
                    {resEducation
                      .filter((e) => e.heading || e.subheading)
                      .map((e, i) => (
                        <div key={i}>
                          <div className="flex justify-between gap-2 font-semibold">
                            <span>{e.heading}</span>
                            <span className="font-mono text-xs font-normal tabular-nums text-neutral-500">
                              {e.period}
                            </span>
                          </div>
                          {e.subheading && (
                            <p className="text-xs text-neutral-600 dark:text-neutral-400">
                              {e.subheading}
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                )}

                {resSkills.trim() && (
                  <div>
                    <p className="text-xs font-bold tracking-wider uppercase text-neutral-500">
                      Skills
                    </p>
                    <p className="mt-1 text-xs leading-relaxed">{resSkills}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {exportError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3.5 text-sm text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exportError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownloadCurrentPdf}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isExporting ? 'Generating A4 PDF...' : 'Download A4 PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
