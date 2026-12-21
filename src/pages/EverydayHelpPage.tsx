import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Info,
  Scale,
  Trash2,
} from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import {
  downloadBytes,
  generateA4TextPdf,
  UnsupportedCharacterError,
} from '../utils/pdfExport';

interface EverydayHelpPageProps {
  initialTab?: string;
  prefill?: Record<string, string>;
}

type HelpTab = 'complaint' | 'bill';
type DraftKind = 'Refund Request' | 'Consumer Complaint' | 'Warranty Claim';

interface BillExplanation {
  summary: string;
  lineItems: string[];
  actionSteps: string[];
  cautions: string[];
  disclaimer: string;
  mode: 'ai' | 'fallback';
  note?: string;
}

const SAMPLE_BILL_TEXT = `ELECTRICITY BILL - MONTHLY STATEMENT
Consumer No: 4092817441
Billing Period: 01 Nov 2026 to 30 Nov 2026
Due Date: 18 Dec 2026
Fixed Meter Charge: Rs. 150.00
Energy Charges (240 units @ Rs. 6.20): Rs. 1,488.00
Fuel Adjustment Surcharge: Rs. 72.00
Previous Arrears: Rs. 0.00
Total Payable by Due Date: Rs. 1,710.00
Late Payment Fee after 18 Dec 2026: Rs. 85.00`;

export function EverydayHelpPage({ initialTab, prefill }: EverydayHelpPageProps) {
  const [tab, setTab] = useState<HelpTab>(() => (initialTab === 'bill' ? 'bill' : 'complaint'));

  useEffect(() => {
    if (initialTab === 'bill' || initialTab === 'complaint') {
      setTab(initialTab);
    }
  }, [initialTab]);

  // Complaint / Refund / Warranty state
  const [draftKind, setDraftKind] = useState<DraftKind>(() => {
    if (
      prefill?.letterType === 'Refund Request' ||
      prefill?.letterType === 'Consumer Complaint' ||
      prefill?.letterType === 'Warranty Claim'
    ) {
      return prefill.letterType;
    }
    return 'Refund Request';
  });
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [companyName, setCompanyName] = useState(() => prefill?.company ?? '');
  const [orderRef, setOrderRef] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [issueDetails, setIssueDetails] = useState('');
  const [requestedResolution, setRequestedResolution] = useState('');
  const [copied, setCopied] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Bill Explainer state
  const [billText, setBillText] = useState('');
  const [billLoading, setBillLoading] = useState(false);
  const [billError, setBillError] = useState<string | null>(null);
  const [billResult, setBillResult] = useState<BillExplanation | null>(null);

  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const letterPreview = useMemo(() => {
    const subjectLine =
      draftKind === 'Refund Request'
        ? `Request for Refund — Reference ${orderRef || '[Order / Invoice No.]'}`
        : draftKind === 'Warranty Claim'
          ? `Warranty Service / Replacement Claim — Reference ${orderRef || '[Serial / Invoice No.]'}`
          : `Formal Customer Complaint — Reference ${orderRef || '[Order / Account No.]'}`;

    const defaultResolution =
      draftKind === 'Refund Request'
        ? 'Please process a full refund to my original payment method within 7 working days and confirm via email.'
        : draftKind === 'Warranty Claim'
          ? 'Please arrange inspection and repair or replacement under the active warranty terms within 7 working days.'
          : 'Please investigate this issue and confirm the corrective steps you will take within 7 working days.';

    return [
      senderName || '[Your Full Name]',
      senderContact || '[Email · Phone]',
      '',
      `Date: ${today}`,
      '',
      'To,',
      `Customer Support / Grievance Officer,`,
      companyName || '[Company / Seller Name]',
      '',
      `Subject: ${subjectLine}`,
      '',
      'Dear Sir / Madam,',
      '',
      `I am writing regarding my purchase or service dated ${purchaseDate || '[Date of Purchase / Service]'} under reference ${orderRef || '[Order / Invoice Number]'} with ${companyName || '[Company / Seller Name]'}.`,
      '',
      issueDetails || '[Describe clearly what went wrong, including dates and any prior support tickets.]',
      '',
      requestedResolution || defaultResolution,
      '',
      'Copies of the invoice and supporting proof can be provided on request. Please treat this notice as a formal record of my request.',
      '',
      'Sincerely,',
      senderName || '[Your Full Name]',
    ].join('\n');
  }, [
    draftKind,
    senderName,
    senderContact,
    companyName,
    orderRef,
    purchaseDate,
    issueDetails,
    requestedResolution,
    today,
  ]);

  const handleDeleteAll = () => {
    setSenderName('');
    setSenderContact('');
    setCompanyName('');
    setOrderRef('');
    setPurchaseDate('');
    setIssueDetails('');
    setRequestedResolution('');
    setBillText('');
    setBillResult(null);
    setBillError(null);
    setExportError(null);
  };

  const handleCopyLetter = async () => {
    try {
      await navigator.clipboard.writeText(letterPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setExportError('Could not copy to clipboard automatically. Please select and copy the preview text.');
    }
  };

  const handleDownloadLetterPdf = async () => {
    setExportError(null);
    if (!senderName.trim() || !companyName.trim() || !issueDetails.trim()) {
      setExportError('Please enter your name, the company/seller name, and the issue details first.');
      return;
    }

    try {
      const bytes = await generateA4TextPdf({
        headerLabel: 'COMMONLY — Draft Letter (Guidance only, not legal advice)',
        title: draftKind,
        bodyText: letterPreview,
        footerNote: 'Prepared with Commonly. Review before sending.',
      });
      downloadBytes(bytes, `${draftKind.toLowerCase().replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      if (err instanceof UnsupportedCharacterError) {
        setExportError(err.message);
      } else {
        setExportError('Could not generate PDF. Please check your entries and try again.');
      }
    }
  };

  const handleExplainBill = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = billText.trim();
    if (trimmed.length < 15) {
      setBillError('Please paste at least 15 characters from your bill or notice.');
      return;
    }
    setBillError(null);
    setBillLoading(true);
    setBillResult(null);

    try {
      const res = await fetch(getApiUrl('/api/explain-bill'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBillError(data.error || 'Could not explain this notice.');
      } else {
        setBillResult(data as BillExplanation);
      }
    } catch {
      setBillError('Network error while contacting the explainer service. Please try again.');
    } finally {
      setBillLoading(false);
    }
  };

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
            EVERYDAY HELP
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
            Practical drafts and plain-language bill explanations
          </h1>
          <p className="text-base text-neutral-600 dark:text-neutral-300">
            Draft clear consumer complaint, refund, or warranty letters, or break down a confusing bill or notice.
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

      {/* Prominent Guidance Disclaimer */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-neutral-300 bg-neutral-50 p-4 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-[#121212] dark:text-neutral-100">
        <Scale className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p>
          <strong>Guidance, not legal or financial advice:</strong> Drafts and explanations here are for practical clarity only. Always check warranty terms, consumer rules, or official billing statements before acting.
        </p>
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'complaint'}
          onClick={() => setTab('complaint')}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            tab === 'complaint'
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
              : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
          }`}
        >
          Complaint / Refund / Warranty Drafts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'bill'}
          onClick={() => setTab('bill')}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            tab === 'bill'
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
              : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
          }`}
        >
          Bill & Notice Explainer
        </button>
      </div>

      {/* TAB 1: COMPLAINT / REFUND / WARRANTY */}
      {tab === 'complaint' && (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
            <div className="space-y-1.5">
              <label htmlFor="draft-kind" className="block text-sm font-medium">
                Draft type
              </label>
              <select
                id="draft-kind"
                value={draftKind}
                onChange={(e) => setDraftKind(e.target.value as DraftKind)}
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              >
                <option value="Refund Request">Refund Request</option>
                <option value="Consumer Complaint">Consumer Complaint</option>
                <option value="Warranty Claim">Warranty Claim</option>
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="help-name" className="block text-sm font-medium">
                  Your full name
                </label>
                <input
                  id="help-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Kabir Mehta"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="help-contact" className="block text-sm font-medium">
                  Email or phone
                </label>
                <input
                  id="help-contact"
                  type="text"
                  value={senderContact}
                  onChange={(e) => setSenderContact(e.target.value)}
                  placeholder="kabir@example.com · 9876543210"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="help-company" className="block text-sm font-medium">
                Company or seller name
              </label>
              <input
                id="help-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Metro Electronics Pvt. Ltd."
                className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="help-order" className="block text-sm font-medium">
                  Order / invoice / ticket reference
                </label>
                <input
                  id="help-order"
                  type="text"
                  value={orderRef}
                  onChange={(e) => setOrderRef(e.target.value)}
                  placeholder="e.g. INV-2026-4412"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="help-date" className="block text-sm font-medium">
                  Purchase / transaction date
                </label>
                <input
                  id="help-date"
                  type="text"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  placeholder="e.g. 12 Nov 2026"
                  className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="help-issue" className="block text-sm font-medium">
                What happened?
              </label>
              <textarea
                id="help-issue"
                rows={4}
                value={issueDetails}
                onChange={(e) => setIssueDetails(e.target.value)}
                placeholder="State factual details: product/service, defect or delay, and any support responses..."
                className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="help-resolution" className="block text-sm font-medium">
                Requested resolution (optional override)
              </label>
              <textarea
                id="help-resolution"
                rows={2}
                value={requestedResolution}
                onChange={(e) => setRequestedResolution(e.target.value)}
                placeholder="Leave blank to use the standard request for your selected draft type."
                className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
              />
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Live draft preview · Guidance, not legal advice
              </p>
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                {letterPreview}
              </pre>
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

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadLetterPdf}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download A4 PDF</span>
              </button>
              <button
                type="button"
                onClick={handleCopyLetter}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white"
              >
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy text'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BILL & NOTICE EXPLAINER */}
      {tab === 'bill' && (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <form
            onSubmit={handleExplainBill}
            className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                Paste bill or notice text
              </h2>
              <button
                type="button"
                onClick={() => {
                  setBillText(SAMPLE_BILL_TEXT);
                  setBillError(null);
                }}
                className="min-h-[36px] rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-700 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white"
              >
                Load sample bill
              </button>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Remove passwords, OTPs, bank account numbers, or card numbers before pasting.
            </p>

            <label htmlFor="bill-text-input" className="sr-only">
              Bill or notice text
            </label>
            <textarea
              id="bill-text-input"
              rows={10}
              value={billText}
              onChange={(e) => {
                setBillText(e.target.value);
                if (billError) setBillError(null);
              }}
              placeholder="Paste the lines from a utility bill, college fee notice, or invoice..."
              className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            />

            {billError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-neutral-950 bg-neutral-50 p-3 text-sm dark:border-white dark:bg-neutral-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{billError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={billLoading}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {billLoading ? 'Explaining in plain language...' : 'Explain this bill'}
            </button>
          </form>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#121212]">
            {!billResult ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <p className="text-base font-semibold text-neutral-950 dark:text-white">
                  Plain-language breakdown appears here
                </p>
                <p className="mt-2 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">
                  Paste your bill or load the sample electricity bill on the left to see key charges, due dates, and practical checks.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {billResult.note && (
                  <div className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-300">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{billResult.note}</span>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                    Summary
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                    {billResult.summary}
                  </p>
                </div>

                {billResult.lineItems.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                      Key items detected
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm text-neutral-800 dark:text-neutral-200">
                      {billResult.lineItems.map((item, idx) => (
                        <li key={idx} className="border-b border-neutral-100 pb-1.5 dark:border-neutral-800">
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                    Suggested next steps
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-800 dark:text-neutral-200">
                    {billResult.actionSteps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-500">
                    Things to double-check
                  </h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
                    {billResult.cautions.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>

                <p className="border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  {billResult.disclaimer}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
