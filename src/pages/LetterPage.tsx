import { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, FileText, Printer } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import {
  BRAND_EMAIL,
  BRAND_NAME,
  BRAND_TAGLINE,
  CAPABILITIES,
  CLOSING_LINE,
  DEFAULT_FOUNDER,
  DEFAULT_OPENING,
  DEFAULT_RECIPIENT,
  INTRO_PARAGRAPHS,
  SITE_URL,
  SUBJECT_LINE,
  buildPlainTextLetter,
} from '../lib/letterContent';
import type { AppRoute } from '../types/commonly';

export function LetterPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [founderName, setFounderName] = useState(DEFAULT_FOUNDER);
  const [recipient, setRecipient] = useState(DEFAULT_RECIPIENT);
  const [salutation, setSalutation] = useState(DEFAULT_OPENING);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (founderName.trim()) params.set('founder', founderName.trim());
    if (recipient.trim()) params.set('to', recipient.trim());
    if (salutation.trim()) params.set('opening', salutation.trim());
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
  }, [founderName, recipient, salutation]);

  const pdfHref = `/api/letter/pdf${queryString}`;
  const docxHref = `/api/letter/docx${queryString}`;

  const plainTextLetter = useMemo(
    () => buildPlainTextLetter({ founderName, recipient, salutation }),
    [founderName, recipient, salutation]
  );

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = async () => {
    setError(null);
    try {
      await navigator.clipboard.writeText(plainTextLetter);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy automatically. Please select the letter text and copy manually.');
    }
  };

  return (
    <section className="mx-auto max-w-[840px] px-4 py-10 sm:px-6 print:max-w-none print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Commonly</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:border-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-neutral-950 dark:text-white" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Text</span>
              </>
            )}
          </button>

          <a
            href={docxHref}
            download="commonly-official-letter.docx"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:border-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download DOCX</span>
          </a>

          <a
            href={pdfHref}
            download="commonly-official-letter.pdf"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download 1-Page PDF</span>
          </a>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-neutral-950 bg-white px-3.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Quick customize bar (hidden when printing) */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3 print:hidden">
        <div>
          <label
            htmlFor="letter-founder"
            className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
          >
            Founder Name
          </label>
          <input
            id="letter-founder"
            type="text"
            value={founderName}
            onChange={(e) => setFounderName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-white"
          />
        </div>
        <div>
          <label
            htmlFor="letter-to"
            className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
          >
            Addressed To
          </label>
          <input
            id="letter-to"
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-white"
          />
        </div>
        <div>
          <label
            htmlFor="letter-salutation"
            className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
          >
            Opening
          </label>
          <input
            id="letter-salutation"
            type="text"
            value={salutation}
            onChange={(e) => setSalutation(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-medium text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-white"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 print:hidden dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* Exact Official Letterhead Sheet */}
      <article className="overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-950 shadow-sm print:rounded-none print:border-0 print:shadow-none">
        <div className="px-8 pb-12 pt-11 sm:px-14 sm:pb-14 sm:pt-12 print:px-8 print:py-6">
          {/* Commonly Brand Header with generous vacant space before the divider line */}
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-900 pb-12 sm:pb-14 print:pb-9">
            <div className="flex items-center gap-4">
              <BrandMark size={42} />
              <div>
                <p className="text-2xl font-bold tracking-[0.18em] text-neutral-950">
                  {BRAND_NAME}
                </p>
                <p className="mt-0.5 text-xs font-medium text-neutral-500">{BRAND_TAGLINE}</p>
              </div>
            </div>
            <div className="text-left text-xs leading-relaxed text-neutral-600 sm:text-right">
              <p className="font-semibold text-neutral-950">{SITE_URL}</p>
              <p>{BRAND_EMAIL}</p>
            </div>
          </header>

          {/* From / To / Contact Rows */}
          <dl className="mt-9 grid gap-1.5 text-[13.5px] text-neutral-700 print:mt-6">
            <div className="flex flex-wrap items-baseline gap-2">
              <dt className="w-20 shrink-0 font-semibold text-neutral-950">From</dt>
              <dd className="text-neutral-800">{founderName}, Founder &mdash; Commonly</dd>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <dt className="w-20 shrink-0 font-semibold text-neutral-950">To</dt>
              <dd className="text-neutral-800">{recipient}</dd>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <dt className="w-20 shrink-0 font-semibold text-neutral-950">Contact</dt>
              <dd className="text-neutral-600">
                {SITE_URL} &nbsp;&middot;&nbsp; {BRAND_EMAIL}
              </dd>
            </div>
          </dl>

          {/* Ruled Subject Line */}
          <div className="mt-6 border-y border-neutral-300 py-3.5 print:mt-4 print:py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
              Subject
            </p>
            <h1 className="mt-0.5 text-[16px] font-bold tracking-tight text-neutral-950">
              {SUBJECT_LINE}
            </h1>
          </div>

          {/* Opening Paragraphs */}
          <div className="mt-7 space-y-4 text-[14.5px] leading-[1.72] text-neutral-800 print:mt-5 print:space-y-2.5 print:text-[11px] print:leading-[1.5]">
            <p className="font-semibold text-neutral-950">{salutation}</p>

            <p>{INTRO_PARAGRAPHS[0]}</p>

            <p>
              <strong className="font-semibold text-neutral-950">Commonly ({SITE_URL})</strong>
              {INTRO_PARAGRAPHS[1].slice(`Commonly (${SITE_URL})`.length)}
            </p>
          </div>

          {/* Core Platform Capabilities 01-06 */}
          <section className="mt-8 print:mt-5" aria-label="Core platform capabilities">
            <h2 className="border-b border-neutral-900 pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-950">
              Core Platform Capabilities
            </h2>
            <ol className="divide-y divide-neutral-200 border-b border-neutral-200">
              {CAPABILITIES.map((item) => (
                <li
                  key={item.numeral}
                  className="grid gap-1 py-3 text-[13.5px] leading-[1.6] sm:grid-cols-[2.25rem_1fr] sm:gap-2 print:py-2 print:text-[10px] print:leading-[1.42]"
                >
                  <span className="font-semibold text-neutral-500">{item.numeral}</span>
                  <div>
                    <p className="font-semibold text-neutral-950">{item.title}</p>
                    <p className="mt-0.5 text-neutral-700">{item.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Closing */}
          <p className="mt-6 text-[13.5px] leading-[1.68] text-neutral-800 print:mt-4 print:text-[10.5px] print:leading-[1.48]">
            {CLOSING_LINE}
          </p>

          {/* Signature Footer */}
          <footer className="mt-9 flex flex-wrap items-end justify-between gap-4 border-t border-neutral-900 pt-5 print:mt-5 print:pt-3.5">
            <div>
              <p className="text-[13.5px] text-neutral-700 print:text-[10.5px]">
                With respect and best regards,
              </p>
              <p className="mt-6 text-lg font-bold tracking-tight text-neutral-950 print:mt-4 print:text-[14px]">
                {founderName}
              </p>
              <p className="text-[13px] font-medium text-neutral-600 print:text-[10.5px]">
                Founder, Commonly
              </p>
            </div>
            <div className="text-left text-xs leading-relaxed text-neutral-500 sm:text-right print:text-[10px]">
              <p className="font-semibold text-neutral-950">{SITE_URL}</p>
              <p>{BRAND_EMAIL}</p>
            </div>
          </footer>

          <div className="mt-7 border-t border-neutral-200 pt-2.5 text-center print:mt-4">
            <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-neutral-500">
              {BRAND_NAME} &nbsp;&middot;&nbsp; {SITE_URL} &nbsp;&middot;&nbsp; {BRAND_EMAIL}
            </p>
          </div>
        </div>
      </article>
    </section>
  );
}
