import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  HrDocsBuilder,
  PrdSpecBuilder,
  SecurityPolicyBuilder,
  SopProcessBuilder,
  SupportReplyBuilder,
  VendorComparisonTool,
} from '../components/CompanyOpsTools';
import { getApiUrl } from '../lib/apiBase';
import { downloadBytes, generateA4TextPdf, UnsupportedCharacterError } from '../utils/pdfExport';

export type WorkspaceTab =
  | 'invoice'
  | 'proposal'
  | 'bug-report'
  | 'prd'
  | 'meeting-notes'
  | 'support-reply'
  | 'nda-explainer'
  | 'release-checklist'
  | 'hr-docs'
  | 'sop'
  | 'security-policy'
  | 'vendor-eval';

type WorkspaceCategory = 'all' | 'software' | 'clients' | 'operations';

interface WorkspacePageProps {
  initialTab?: string;
}

const VALID_TABS = new Set<WorkspaceTab>([
  'invoice',
  'proposal',
  'bug-report',
  'prd',
  'meeting-notes',
  'support-reply',
  'nda-explainer',
  'release-checklist',
  'hr-docs',
  'sop',
  'security-policy',
  'vendor-eval',
]);

const CATEGORY_LIST: Array<{ id: WorkspaceCategory; label: string }> = [
  { id: 'all', label: 'All tools (12)' },
  { id: 'software', label: 'Software & Tech' },
  { id: 'clients', label: 'Clients & Support' },
  { id: 'operations', label: 'Operations, HR & Risk' },
];

const TAB_LIST: Array<{ id: WorkspaceTab; label: string; category: Exclude<WorkspaceCategory, 'all'> }> = [
  { id: 'invoice', label: 'Client Invoice', category: 'clients' },
  { id: 'proposal', label: 'Proposal & SOW', category: 'clients' },
  { id: 'support-reply', label: 'Support & Escalation', category: 'clients' },
  { id: 'prd', label: 'PRD & API Spec', category: 'software' },
  { id: 'bug-report', label: 'Bug & Postmortem', category: 'software' },
  { id: 'release-checklist', label: 'Release Checklist', category: 'software' },
  { id: 'security-policy', label: 'Security & Privacy', category: 'software' },
  { id: 'meeting-notes', label: 'Meeting Notes', category: 'operations' },
  { id: 'hr-docs', label: 'Hiring & HR Pack', category: 'operations' },
  { id: 'sop', label: 'SOP & Process', category: 'operations' },
  { id: 'nda-explainer', label: 'NDA & Contract', category: 'operations' },
  { id: 'vendor-eval', label: 'Vendor Comparison', category: 'operations' },
];

export function WorkspacePage({ initialTab }: WorkspacePageProps) {
  const [tab, setTab] = useState<WorkspaceTab>(() =>
    initialTab && VALID_TABS.has(initialTab as WorkspaceTab) ? (initialTab as WorkspaceTab) : 'invoice'
  );
  const [category, setCategory] = useState<WorkspaceCategory>('all');

  useEffect(() => {
    if (initialTab && VALID_TABS.has(initialTab as WorkspaceTab)) {
      setTab(initialTab as WorkspaceTab);
      setCategory('all');
    }
  }, [initialTab]);

  const visibleTabs = useMemo(
    () => (category === 'all' ? TAB_LIST : TAB_LIST.filter((t) => t.category === category)),
    [category]
  );

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          Business & Software Teams
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Solve the core issues every company faces
        </h1>
        <p className="text-base text-neutral-600 dark:text-neutral-300">
          Built for software teams, agencies, startups, and growing companies — handle billing, proposals, product specs, outages, customer escalations, hiring, SOPs, security policies, contracts, and vendor decisions in one place.
        </p>
      </div>

      {/* Category filter row */}
      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter company tools by area">
        {CATEGORY_LIST.map((item) => {
          const active = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCategory(item.id);
                const nextList = item.id === 'all' ? TAB_LIST : TAB_LIST.filter((t) => t.category === item.id);
                if (!nextList.some((t) => t.id === tab) && nextList[0]) {
                  setTab(nextList[0].id);
                }
              }}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                active
                  ? 'border-b-2 border-neutral-950 bg-neutral-100 text-neutral-950 dark:border-white dark:bg-neutral-900 dark:text-white'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Tool Tab Bar */}
      <div
        className="mt-4 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800"
        role="tablist"
        aria-label="Business and software team tools"
      >
        {visibleTabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-8">
        {tab === 'invoice' && <InvoiceBuilder />}
        {tab === 'proposal' && <ProposalBuilder />}
        {tab === 'support-reply' && <SupportReplyBuilder />}
        {tab === 'prd' && <PrdSpecBuilder />}
        {tab === 'bug-report' && <BugPostmortemBuilder />}
        {tab === 'release-checklist' && <ReleaseChecklistTool />}
        {tab === 'security-policy' && <SecurityPolicyBuilder />}
        {tab === 'meeting-notes' && <MeetingNotesTool />}
        {tab === 'hr-docs' && <HrDocsBuilder />}
        {tab === 'sop' && <SopProcessBuilder />}
        {tab === 'nda-explainer' && <NdaExplainerTool />}
        {tab === 'vendor-eval' && <VendorComparisonTool />}
      </div>
    </div>
  );
}

/* =========================================================
   1. Client / Tax Invoice Builder
   ========================================================= */
interface LineItem {
  description: string;
  qty: number;
  rate: number;
}

const CURRENCIES: Record<'INR' | 'USD' | 'EUR', { symbol: string; pdfPrefix: string }> = {
  INR: { symbol: 'Rs.', pdfPrefix: 'Rs.' },
  USD: { symbol: '$', pdfPrefix: '$' },
  EUR: { symbol: 'EUR ', pdfPrefix: 'EUR ' },
};

function InvoiceBuilder() {
  const today = new Date().toISOString().slice(0, 10);
  const dueDefault = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const [company, setCompany] = useState('Your Software Studio');
  const [companyEmail, setCompanyEmail] = useState('billing@yourstudio.com');
  const [companyTaxId, setCompanyTaxId] = useState('');
  const [client, setClient] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('INV-2026-001');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(dueDefault);
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'EUR'>('INR');
  const [taxRate, setTaxRate] = useState(18);
  const [discountRate, setDiscountRate] = useState(0);
  const [notes, setNotes] = useState('Thank you for your business. Please reference the invoice number with your payment.');
  const [items, setItems] = useState<LineItem[]>([
    { description: 'Frontend development — Milestone 1', qty: 1, rate: 25000 },
    { description: 'API integration & QA testing', qty: 1, rate: 10000 },
  ]);
  const [error, setError] = useState<string | null>(null);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.rate) || 0), 0),
    [items]
  );
  const discountAmt = subtotal * (Math.min(100, Math.max(0, Number(discountRate) || 0)) / 100);
  const taxable = Math.max(0, subtotal - discountAmt);
  const taxAmt = taxable * (Math.min(100, Math.max(0, Number(taxRate) || 0)) / 100);
  const total = taxable + taxAmt;
  const fmt = (n: number) => `${CURRENCIES[currency].pdfPrefix}${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const updateItem = (idx: number, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleDownloadPdf = async () => {
    setError(null);
    try {
      const lines = [
        `Invoice No: ${invoiceNo}`,
        `Issue Date: ${issueDate}    |    Due Date: ${dueDate}`,
        '',
        `From: ${company || 'Software Studio'}`,
        companyEmail ? `Email: ${companyEmail}` : '',
        companyTaxId ? `Tax / GST ID: ${companyTaxId}` : '',
        '',
        `Bill To: ${client || '[Client Name]'}`,
        clientEmail ? `Email: ${clientEmail}` : '',
        '',
        '---------------------------------------------------------------------',
        'LINE ITEMS',
        '---------------------------------------------------------------------',
        ...items.map((it, idx) => {
          const lineTotal = (Number(it.qty) || 0) * (Number(it.rate) || 0);
          return `${idx + 1}. ${it.description || 'Service'}  —  ${it.qty} x ${fmt(Number(it.rate) || 0)}  =  ${fmt(lineTotal)}`;
        }),
        '---------------------------------------------------------------------',
        `Subtotal: ${fmt(subtotal)}`,
        discountAmt > 0 ? `Discount (${discountRate}%): -${fmt(discountAmt)}` : '',
        `Tax (${taxRate}%): ${fmt(taxAmt)}`,
        `TOTAL DUE: ${fmt(total)}`,
        '',
        notes ? `Notes: ${notes}` : '',
      ].filter((l) => l !== '');

      const bytes = await generateA4TextPdf({
        headerLabel: `${company || 'COMMONLY'} — Tax Invoice`,
        title: `Invoice ${invoiceNo}`,
        bodyText: lines.join('\n'),
        footerNote: 'Generated locally in your browser. Verify figures before sending.',
      });
      downloadBytes(bytes, `${invoiceNo.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
    } catch (err) {
      setError(err instanceof UnsupportedCharacterError ? err.message : 'Could not create invoice PDF.');
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-5 lg:col-span-3">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your company / studio" value={company} onChange={setCompany} />
          <Field label="Billing email" value={companyEmail} onChange={setCompanyEmail} type="email" />
          <Field label="GST / Tax ID (optional)" value={companyTaxId} onChange={setCompanyTaxId} placeholder="e.g. 29ABCDE1234F1Z5" />
          <Field label="Invoice number" value={invoiceNo} onChange={setInvoiceNo} />
          <Field label="Client name / company" value={client} onChange={setClient} placeholder="e.g. Northwind Labs" />
          <Field label="Client email" value={clientEmail} onChange={setClientEmail} type="email" placeholder="accounts@client.com" />
          <Field label="Issue date" value={issueDate} onChange={setIssueDate} type="date" />
          <Field label="Due date" value={dueDate} onChange={setDueDate} type="date" />
        </div>

        <div className="space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Line items</h3>
            <button
              type="button"
              onClick={() => setItems((prev) => [...prev, { description: '', qty: 1, rate: 0 }])}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-800 dark:text-white dark:hover:border-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add item</span>
            </button>
          </div>

          <div className="space-y-2">
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={it.description}
                  onChange={(e) => updateItem(idx, { description: e.target.value })}
                  placeholder="Service or deliverable"
                  className="col-span-6 min-h-[40px] rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
                />
                <input
                  type="number"
                  min="0"
                  value={it.qty}
                  onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                  aria-label="Quantity"
                  className="col-span-2 min-h-[40px] rounded-lg border border-neutral-200 bg-neutral-50 px-2 text-sm tabular-nums text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
                />
                <input
                  type="number"
                  min="0"
                  value={it.rate}
                  onChange={(e) => updateItem(idx, { rate: Number(e.target.value) })}
                  aria-label="Unit rate"
                  className="col-span-3 min-h-[40px] rounded-lg border border-neutral-200 bg-neutral-50 px-2 text-sm tabular-nums text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
                />
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove item"
                  className="col-span-1 flex min-h-[40px] items-center justify-center rounded-lg border border-neutral-200 text-neutral-500 hover:border-neutral-950 hover:text-neutral-950 disabled:opacity-30 dark:border-neutral-800 dark:hover:border-white dark:hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">Currency</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as 'INR' | 'USD' | 'EUR')}
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
            >
              <option value="INR">INR (Rs.)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <Field label="Tax / GST (%)" value={String(taxRate)} onChange={(v) => setTaxRate(Number(v) || 0)} type="number" />
          <Field label="Discount (%)" value={String(discountRate)} onChange={(v) => setDiscountRate(Number(v) || 0)} type="number" />
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">Payment notes</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
      </div>

      {/* Live Preview */}
      <aside className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 lg:col-span-2 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
            <div>
              <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Invoice preview</p>
              <h3 className="text-lg font-bold text-neutral-950 tabular-nums dark:text-white">{invoiceNo}</h3>
            </div>
            <div className="text-right text-xs text-neutral-600 tabular-nums dark:text-neutral-400">
              <p>Issued {issueDate}</p>
              <p>Due {dueDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-neutral-500 dark:text-neutral-400">From</p>
              <p className="font-semibold text-neutral-950 dark:text-white">{company || '—'}</p>
              {companyTaxId && <p className="font-mono text-neutral-500 dark:text-neutral-400">{companyTaxId}</p>}
            </div>
            <div>
              <p className="text-neutral-500 dark:text-neutral-400">Bill to</p>
              <p className="font-semibold text-neutral-950 dark:text-white">{client || 'Client name'}</p>
              {clientEmail && <p className="text-neutral-500 dark:text-neutral-400">{clientEmail}</p>}
            </div>
          </div>

          <div className="divide-y divide-neutral-200 border-y border-neutral-200 text-xs dark:divide-neutral-800 dark:border-neutral-800">
            {items.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 py-2.5">
                <span className="truncate text-neutral-800 dark:text-neutral-200">
                  {it.description || 'Service item'} × {it.qty}
                </span>
                <span className="shrink-0 font-mono tabular-nums text-neutral-950 dark:text-white">
                  {fmt((Number(it.qty) || 0) * (Number(it.rate) || 0))}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{fmt(subtotal)}</span>
            </div>
            {discountAmt > 0 && (
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Discount ({discountRate}%)</span>
                <span className="font-mono tabular-nums">-{fmt(discountAmt)}</span>
              </div>
            )}
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span>Tax ({taxRate}%)</span>
              <span className="font-mono tabular-nums">{fmt(taxAmt)}</span>
            </div>
            <div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-bold text-neutral-950 dark:border-neutral-800 dark:text-white">
              <span>Total due</span>
              <span className="font-mono tabular-nums">{fmt(total)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-2">
          {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download A4 Invoice PDF</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

/* =========================================================
   2. Project Proposal & Statement of Work (SOW) Builder
   ========================================================= */
function ProposalBuilder() {
  const [client, setClient] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [timeline, setTimeline] = useState('4 weeks');
  const [budget, setBudget] = useState('');
  const [brief, setBrief] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildLocalSow = () => {
    return [
      `PROJECT PROPOSAL / STATEMENT OF WORK`,
      `Project: ${projectTitle || 'Custom Software Project'}`,
      `Prepared For: ${client || '[Client Name]'}`,
      `Estimated Timeline: ${timeline || 'To be confirmed'}`,
      budget ? `Estimated Budget: ${budget}` : '',
      '',
      `1. Objective`,
      brief || 'Deliver a reliable, well-tested software solution aligned with the client goals listed below.',
      '',
      `2. Scope of Work`,
      `- Discovery, requirements confirmation, and technical architecture`,
      `- UI/UX design review and responsive implementation`,
      `- Core feature development, validation, and integration`,
      `- Quality assurance, bug fixing, and deployment handover`,
      '',
      `3. Deliverables`,
      `- Complete source code repository and setup documentation`,
      `- Staging preview for client review and final production release`,
      `- Short handover walkthrough session`,
      '',
      `4. Out of Scope`,
      `- Third-party hosting, paid API subscriptions, and domain fees`,
      `- Post-launch feature additions outside the agreed scope (quoted separately)`,
      '',
      `5. Acceptance Criteria`,
      `- Agreed user flows tested and approved by the client before final sign-off.`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');
  };

  const handleGenerate = async () => {
    if (!brief.trim() && !projectTitle.trim()) {
      setError('Enter a project title or brief so we can build the proposal.');
      return;
    }
    setError(null);
    setLoading(true);
    const localDraft = buildLocalSow();
    try {
      const res = await fetch(getApiUrl('/api/company-draft'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'proposal', input: localDraft }),
      });
      const data = await res.json();
      setOutput(res.ok && data.mode === 'ai' && data.draft ? data.draft : localDraft);
    } catch {
      setOutput(localDraft);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client / company" value={client} onChange={setClient} placeholder="e.g. Acme Retail" />
          <Field label="Project title" value={projectTitle} onChange={setProjectTitle} placeholder="e.g. Inventory Web App" />
          <Field label="Timeline" value={timeline} onChange={setTimeline} placeholder="e.g. 6 weeks" />
          <Field label="Budget / fee (optional)" value={budget} onChange={setBudget} placeholder="e.g. Rs. 1,20,000" />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Project brief & goals
          </span>
          <textarea
            rows={7}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Describe what the client wants built, key screens/features, integrations, and any deadlines..."
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
        {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGenerate()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-70 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          {loading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Wand2 className="h-4 w-4" />}
          <span>{loading ? 'Generating...' : 'Generate Proposal & SOW'}</span>
        </button>
      </div>

      <div className="flex flex-col space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Editable proposal draft</h3>
          <div className="flex items-center gap-2">
            <CopyButton
              text={output}
              copied={copied}
              onCopy={() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            />
            <button
              type="button"
              disabled={!output.trim()}
              onClick={async () => {
                try {
                  const bytes = await generateA4TextPdf({
                    headerLabel: 'COMMONLY — Proposal & SOW',
                    title: projectTitle || 'Software Project Proposal',
                    bodyText: output,
                  });
                  downloadBytes(bytes, 'project-proposal.pdf');
                } catch (err) {
                  setError(err instanceof UnsupportedCharacterError ? err.message : 'PDF export failed.');
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-neutral-950"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>
        <textarea
          rows={14}
          value={output}
          onChange={(e) => setOutput(e.target.value)}
          placeholder="Your structured proposal / Statement of Work will appear here so you can edit every word before downloading."
          className="w-full flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
        />
      </div>
    </div>
  );
}

/* =========================================================
   3. Bug Report & Incident Postmortem Builder
   ========================================================= */
function BugPostmortemBuilder() {
  const [kind, setKind] = useState<'bug' | 'postmortem'>('bug');
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState('High');
  const [env, setEnv] = useState('Production — Chrome / Node 22');
  const [steps, setSteps] = useState('');
  const [expected, setExpected] = useState('');
  const [actual, setActual] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markdown = useMemo(() => {
    if (kind === 'bug') {
      return [
        `## Bug: ${title || '[Short summary]'}`,
        `- **Severity:** ${severity}`,
        `- **Environment:** ${env || 'N/A'}`,
        '',
        `### Steps to Reproduce`,
        steps || '1. Navigate to...\n2. Click...\n3. Observe error',
        '',
        `### Expected Behavior`,
        expected || 'Describe what should have happened.',
        '',
        `### Actual Behavior`,
        actual || 'Describe what actually happened (include error message).',
      ].join('\n');
    }
    return [
      `## Incident Postmortem: ${title || '[Incident title]'}`,
      `- **Severity:** ${severity}`,
      `- **Affected Systems:** ${env || 'N/A'}`,
      '',
      `### Impact & Timeline`,
      steps || '- Start time:\n- Detection time:\n- Resolution time:',
      '',
      `### Root Cause`,
      expected || 'Explain the underlying technical cause.',
      '',
      `### Resolution & Follow-Up Actions`,
      actual || '- Fix deployed:\n- Preventive action item:',
    ].join('\n');
  }, [kind, title, severity, env, steps, expected, actual]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setKind('bug')}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
              kind === 'bug'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
            }`}
          >
            QA Bug Report
          </button>
          <button
            type="button"
            onClick={() => setKind('postmortem')}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold ${
              kind === 'postmortem'
                ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                : 'border border-neutral-200 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300'
            }`}
          >
            Incident Postmortem
          </button>
        </div>
        <Field label={kind === 'bug' ? 'Bug title' : 'Incident title'} value={title} onChange={setTitle} placeholder={kind === 'bug' ? 'e.g. Checkout button fails on Safari mobile' : 'e.g. Payment webhook timeout outage'} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">Severity</span>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white"
            >
              <option>Critical (P0)</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </label>
          <Field label={kind === 'bug' ? 'Environment' : 'Affected systems'} value={env} onChange={setEnv} />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            {kind === 'bug' ? 'Steps to reproduce' : 'Impact & timeline'}
          </span>
          <textarea rows={3} value={steps} onChange={(e) => setSteps(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            {kind === 'bug' ? 'Expected behavior' : 'Root cause'}
          </span>
          <textarea rows={2} value={expected} onChange={(e) => setExpected(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white" />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            {kind === 'bug' ? 'Actual behavior' : 'Resolution & preventive actions'}
          </span>
          <textarea rows={2} value={actual} onChange={(e) => setActual(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white" />
        </label>
      </div>

      <div className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Markdown ticket preview</h3>
          <div className="flex gap-2">
            <CopyButton
              text={markdown}
              copied={copied}
              onCopy={() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            />
            <button
              type="button"
              onClick={async () => {
                setError(null);
                try {
                  const bytes = await generateA4TextPdf({
                    headerLabel: kind === 'bug' ? 'QA Bug Report' : 'Incident Postmortem',
                    title: title || 'Report',
                    bodyText: markdown.replace(/[#*`]/g, ''),
                  });
                  downloadBytes(bytes, kind === 'bug' ? 'bug-report.pdf' : 'incident-postmortem.pdf');
                } catch (err) {
                  setError(err instanceof UnsupportedCharacterError ? err.message : 'PDF export failed.');
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </div>
        {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}
        <pre className="whitespace-pre-wrap rounded-xl border border-neutral-200 bg-neutral-50 p-4 font-mono text-xs leading-relaxed text-neutral-900 dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-neutral-200">
          {markdown}
        </pre>
      </div>
    </div>
  );
}

/* =========================================================
   4. Meeting Notes -> Action Items Extractor
   ========================================================= */
interface MeetingResult {
  summary: string;
  decisions: string[];
  actionItems: string[];
  openQuestions: string[];
  mode?: string;
}

function MeetingNotesTool() {
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<MeetingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleExtract = async () => {
    if (notes.trim().length < 10) {
      setError('Paste at least a few lines of meeting notes first.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/company-draft'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'meeting-notes', input: notes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not process notes.');
      setResult(data as MeetingResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const formattedMd = result
    ? [
        `## Summary\n${result.summary}`,
        `## Decisions\n${result.decisions.map((d) => `- ${d}`).join('\n')}`,
        `## Action Items\n${result.actionItems.map((a) => `- [ ] ${a}`).join('\n')}`,
        result.openQuestions.length ? `## Open Questions\n${result.openQuestions.map((q) => `- ${q}`).join('\n')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
    : '';

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Paste raw meeting notes or standup update
          </span>
          <textarea
            rows={12}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={'Agreed to launch v2 landing page next Tuesday.\nAction: Priya will finish mobile QA by Friday.\nAction: Rahul needs to update pricing docs and send invoice to Acme.\nOpen question: Should we keep legacy API active for 30 days?'}
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
        {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleExtract()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-70 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          {loading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Wand2 className="h-4 w-4" />}
          <span>{loading ? 'Extracting...' : 'Extract decisions & action items'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        {!result ? (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Your structured summary, decisions, action items, and open questions will appear here.
          </p>
        ) : (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {result.mode === 'ai' ? 'AI structured summary' : 'Local text breakdown'}
              </p>
              <CopyButton
                text={formattedMd}
                copied={copied}
                onCopy={() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
              />
            </div>
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Summary</h3>
              <p className="mt-1 text-neutral-700 dark:text-neutral-300">{result.summary}</p>
            </div>
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Decisions</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                {result.decisions.map((d, i) => <li key={i}>{d}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Action items</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                {result.actionItems.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
            {result.openQuestions.length > 0 && (
              <div>
                <h3 className="font-bold text-neutral-950 dark:text-white">Open questions</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                  {result.openQuestions.map((q, i) => <li key={i}>{q}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   5. NDA / Contract Clause Plain-Language Explainer
   ========================================================= */
interface NdaResult {
  summary: string;
  obligations: string[];
  watchOuts: string[];
  disclaimer: string;
  mode?: string;
}

function NdaExplainerTool() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<NdaResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExplain = async () => {
    if (text.trim().length < 15) {
      setError('Paste at least a sentence or clause from your NDA or contract.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(getApiUrl('/api/company-draft'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'nda-explainer', input: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not explain clause.');
      setResult(data as NdaResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Paste an NDA, freelance agreement, or SLA clause
          </span>
          <textarea
            rows={11}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste confidentiality, IP ownership, termination notice, or payment clauses here..."
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
        {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleExplain()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-70 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          {loading ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" /> : <Wand2 className="h-4 w-4" />}
          <span>{loading ? 'Analyzing...' : 'Explain in plain language'}</span>
        </button>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
        {!result ? (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            A calm, plain-language breakdown of obligations, timeframes, and watch-outs will appear here. Guidance only — not legal advice.
          </p>
        ) : (
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Plain-language summary</h3>
              <p className="mt-1 text-neutral-700 dark:text-neutral-300">{result.summary}</p>
            </div>
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Key obligations & terms</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                {result.obligations.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-neutral-950 dark:text-white">Worth double-checking</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700 dark:text-neutral-300">
                {result.watchOuts.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
            <p className="border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              {result.disclaimer}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   6. Software Release & Launch Checklist (localStorage)
   ========================================================= */
const CHECKLIST_KEY = 'commonly_release_checklist_v1';
const DEFAULT_RELEASE_ITEMS = [
  'All automated tests and type checks pass',
  'Database migration tested and backup verified',
  'Environment variables and API keys checked on server',
  'Error logging, uptime monitoring, and alerts active',
  'Critical user flows smoke-tested on mobile and desktop',
  'Rollback plan documented in case of issues',
  'Release notes and customer support update ready',
];

interface ChecklistEntry {
  id: string;
  label: string;
  done: boolean;
}

function ReleaseChecklistTool() {
  const [items, setItems] = useState<ChecklistEntry[]>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_KEY);
      if (raw) return JSON.parse(raw) as ChecklistEntry[];
    } catch {
      // ignore
    }
    return DEFAULT_RELEASE_ITEMS.map((label, i) => ({ id: `r-${i}`, label, done: false }));
  });
  const [newItem, setNewItem] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [items]);

  const doneCount = items.filter((i) => i.done).length;
  const md = items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.label}`).join('\n');

  const handleAdd = () => {
    const trimmed = newItem.trim();
    if (!trimmed) return;
    setItems((prev) => [...prev, { id: `c-${Date.now()}`, label: trimmed, done: false }]);
    setNewItem('');
  };

  return (
    <div className="max-w-3xl space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <h3 className="text-lg font-bold text-neutral-950 dark:text-white">
            Pre-launch release checklist
          </h3>
          <p className="text-xs text-neutral-600 tabular-nums dark:text-neutral-400">
            {doneCount} of {items.length} completed · Saved locally in this browser
          </p>
        </div>
        <div className="flex gap-2">
          <CopyButton
            text={md}
            copied={copied}
            onCopy={() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            }}
          />
          <button
            type="button"
            onClick={() => setItems(DEFAULT_RELEASE_ITEMS.map((label, i) => ({ id: `r-${i}`, label, done: false })))}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-3">
            <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)))
                }
                className="h-4 w-4 accent-neutral-950 dark:accent-white"
              />
              <span className={item.done ? 'line-through text-neutral-400 dark:text-neutral-500' : 'text-neutral-900 dark:text-neutral-100'}>
                {item.label}
              </span>
            </label>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              aria-label={`Remove ${item.label}`}
              className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex gap-2 pt-2">
        <input
          type="text"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Add a custom launch step..."
          className="min-h-[42px] flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   Shared Minimal Helpers
   ========================================================= */
function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-[42px] w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:placeholder:text-neutral-500 dark:focus:border-white"
      />
    </label>
  );
}

function CopyButton({
  text,
  copied,
  onCopy,
}: {
  text: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          onCopy();
        } catch {
          // ignore
        }
      }}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-medium text-neutral-800 hover:border-neutral-950 disabled:opacity-40 dark:border-neutral-800 dark:text-neutral-200 dark:hover:border-white"
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}
