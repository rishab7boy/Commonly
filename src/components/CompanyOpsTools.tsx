import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import { downloadBytes, generateA4TextPdf, UnsupportedCharacterError } from '../utils/pdfExport';

async function runCompanyDraft(task: string, fallbackDraft: string): Promise<string> {
  try {
    const res = await fetch(getApiUrl('/api/company-draft'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, input: fallbackDraft }),
    });
    const data = await res.json();
    if (res.ok && data.mode === 'ai' && data.draft) {
      return String(data.draft);
    }
    return fallbackDraft;
  } catch {
    return fallbackDraft;
  }
}

function InputField({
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

function SmallCopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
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

/* =========================================================
   7. PRD & API Spec Brief Builder
   ========================================================= */
export function PrdSpecBuilder() {
  const [featureName, setFeatureName] = useState('');
  const [productName, setProductName] = useState('');
  const [targetUser, setTargetUser] = useState('Operations team & customers');
  const [notes, setNotes] = useState('');
  const [apiHints, setApiHints] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildLocalPrd = () =>
    [
      `PRODUCT REQUIREMENTS DOCUMENT (PRD)`,
      `Feature: ${featureName || '[Feature Name]'}`,
      `Product: ${productName || '[Product / App]'}`,
      `Target Users: ${targetUser || 'Customers and internal team'}`,
      '',
      '1. Problem Statement',
      notes || 'Clearly describe the real customer or team problem this feature solves and why it matters now.',
      '',
      '2. User Stories',
      `- As a ${targetUser || 'user'}, I can complete the core workflow quickly with clear feedback.`,
      '- As an admin or support member, I can review status and recover easily from errors.',
      '',
      '3. Functional & API Notes',
      apiHints || '- Define request/response inputs, validation rules, auth checks, and rate limits before development.',
      '',
      '4. Edge Cases & Risks',
      '- Empty states, slow or failed network requests, duplicate submissions, and permission boundaries.',
      '- Backwards compatibility for existing records and mobile screen readability.',
      '',
      '5. Acceptance Criteria',
      '- Primary happy path works end-to-end with validation and clear error messages.',
      '- Verified across desktop and mobile viewports before release.',
      '',
      '6. Metrics to Track After Launch',
      '- Completion rate, error rate, support ticket volume, and time-to-complete (baseline before shipping).',
    ].join('\n');

  const handleGenerate = async () => {
    if (!featureName.trim() && notes.trim().length < 10) {
      setError('Enter a feature name or brief problem description first.');
      return;
    }
    setError(null);
    setLoading(true);
    const result = await runCompanyDraft('prd', buildLocalPrd());
    setOutput(result);
    setLoading(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="Feature / module name" value={featureName} onChange={setFeatureName} placeholder="e.g. Role-based audit logs" />
          <InputField label="Product / platform" value={productName} onChange={setProductName} placeholder="e.g. Billing Portal v2" />
        </div>
        <InputField label="Primary users" value={targetUser} onChange={setTargetUser} placeholder="e.g. Finance admins, SaaS customers" />
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Problem & core requirements
          </span>
          <textarea
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe what customers/teams keep struggling with, must-have workflows, and what should stay out of scope for v1..."
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            API / data notes (optional)
          </span>
          <textarea
            rows={3}
            value={apiHints}
            onChange={(e) => setApiHints(e.target.value)}
            placeholder="e.g. GET /api/audit-logs?from=&to=, requires admin role, store 90 days..."
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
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
          <span>{loading ? 'Drafting PRD...' : 'Generate PRD & Spec Brief'}</span>
        </button>
      </div>

      <DraftOutputPanel
        title="Editable PRD draft"
        placeholder="Your structured PRD with user stories, API notes, edge cases, and acceptance criteria will appear here."
        output={output}
        setOutput={setOutput}
        pdfTitle={featureName || 'PRD Brief'}
        pdfHeader="COMMONLY — PRD & API Spec"
        filename="prd-spec-brief.pdf"
        onError={setError}
      />
    </div>
  );
}

/* =========================================================
   8. Customer Support & Escalation Reply Builder
   ========================================================= */
export function SupportReplyBuilder() {
  const [scenario, setScenario] = useState<'delay' | 'outage' | 'billing' | 'escalation'>('delay');
  const [customer, setCustomer] = useState('');
  const [company, setCompany] = useState('');
  const [details, setDetails] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scenarioLabel: Record<typeof scenario, string> = {
    delay: 'Delivery / Project Delay',
    outage: 'Service Outage / Downtime Update',
    billing: 'Billing Dispute / Refund Review',
    escalation: 'Frustrated Customer Escalation',
  };

  const buildLocalReply = () => {
    const subjectLine = `Subject: Update regarding ${scenarioLabel[scenario]}${company ? ` — ${company}` : ''}`;
    return [
      subjectLine,
      '',
      `Hi ${customer || '[Customer Name]'},`,
      '',
      `Thank you for reaching out and letting us know. I completely understand how frustrating this situation is, and I am sorry for the inconvenience caused.`,
      '',
      details || `[Briefly state what happened in plain, honest language without shifting blame.]`,
      '',
      `What we are doing next:`,
      nextStep || `- Our team is actively reviewing this case.\n- We will share a concrete update by [date / time].\n- If you need urgent assistance in the meantime, reply directly to this email with your order or ticket ID.`,
      '',
      `Thank you for your patience and continued trust.`,
      '',
      `Best regards,`,
      `${company ? `${company} Support Team` : '[Your Name & Team]'}`,
    ].join('\n');
  };

  const handleGenerate = async () => {
    if (details.trim().length < 8 && !nextStep.trim()) {
      setError('Add a short summary of the customer issue first.');
      return;
    }
    setError(null);
    setLoading(true);
    const result = await runCompanyDraft('support-reply', buildLocalReply());
    setOutput(result);
    setLoading(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(scenarioLabel) as Array<keyof typeof scenarioLabel>).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setScenario(key)}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                scenario === key
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {scenarioLabel[key]}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="Customer / client name" value={customer} onChange={setCustomer} placeholder="e.g. Ananya" />
          <InputField label="Your company name" value={company} onChange={setCompany} placeholder="e.g. Acme Tech" />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            What happened (facts only)
          </span>
          <textarea
            rows={4}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="e.g. Checkout webhooks were delayed for 40 minutes due to a third-party outage; orders are now processing normally..."
            className="w-full rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Next steps / resolution ETA (optional)
          </span>
          <textarea
            rows={3}
            value={nextStep}
            onChange={(e) => setNextStep(e.target.value)}
            placeholder="e.g. Reviewing duplicate charge for Ticket #482; refund confirmation within 3 business days..."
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
          <span>{loading ? 'Writing reply...' : 'Draft Calm Support Reply'}</span>
        </button>
      </div>

      <DraftOutputPanel
        title="Ready-to-send email draft"
        placeholder="Review and personalize every detail before sending to your customer."
        output={output}
        setOutput={setOutput}
        pdfTitle={`Support Reply — ${scenarioLabel[scenario]}`}
        pdfHeader="COMMONLY — Customer Support Reply"
        filename="support-reply.pdf"
        onError={setError}
      />
    </div>
  );
}

/* =========================================================
   9. Hiring & HR Document Pack (Software + Any Company)
   ========================================================= */
export function HrDocsBuilder() {
  const [docType, setDocType] = useState<'jd' | 'offer' | 'experience' | 'internship'>('jd');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [personName, setPersonName] = useState('');
  const [location, setLocation] = useState('Remote / Hybrid');
  const [compensationOrDates, setCompensationOrDates] = useState('');
  const [highlights, setHighlights] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels: Record<typeof docType, string> = {
    jd: 'Job Description',
    offer: 'Offer Letter',
    internship: 'Internship Certificate',
    experience: 'Experience Letter',
  };

  const buildLocalHr = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (docType === 'jd') {
      return [
        `JOB DESCRIPTION — ${role || '[Role Title]'}`,
        `Company: ${company || '[Company Name]'}`,
        `Location / Mode: ${location || 'Remote / On-site'}`,
        compensationOrDates ? `Compensation Range: ${compensationOrDates}` : '',
        '',
        'About the Role',
        highlights || `We are looking for a reliable ${role || 'team member'} to collaborate across teams, solve practical problems, and deliver quality work.`,
        '',
        'Key Responsibilities',
        '- Own day-to-day deliverables cleanly and communicate progress early.',
        '- Collaborate with product, operations, or client stakeholders.',
        '- Document processes and maintain high quality standards.',
        '',
        'What We Look For',
        '- Strong problem-solving habits and clear written communication.',
        '- Relevant portfolio, project work, or hands-on experience.',
        '- Ability to learn fast and work responsibly in a team.',
      ]
        .filter((l) => l !== '')
        .join('\n');
    }
    if (docType === 'offer') {
      return [
        `Date: ${today}`,
        `${company || '[Company Name]'}`,
        '',
        `Dear ${personName || '[Candidate Name]'},`,
        '',
        `We are pleased to offer you the position of ${role || '[Role Title]'} at ${company || '[Company Name]'} (${location || 'location to be confirmed'}).`,
        '',
        `Key Terms:`,
        `- Compensation / Stipend: ${compensationOrDates || '[Enter salary/stipend details]'}`,
        `- Expected Start Date: [Insert Start Date]`,
        `- Reporting To: [Manager Name & Role]`,
        highlights ? `- Additional Notes: ${highlights}` : '',
        '',
        `This offer is subject to standard verification of your supporting documents and signing of our employment agreement. Please confirm your acceptance by [Response Deadline].`,
        '',
        `Warm regards,`,
        `[Authorized Signatory]`,
        `${company || '[Company Name]'}`,
      ]
        .filter(Boolean)
        .join('\n');
    }
    return [
      `Date: ${today}`,
      `${company || '[Company Name]'}`,
      '',
      docType === 'internship' ? 'INTERNSHIP COMPLETION CERTIFICATE' : 'EXPERIENCE / RELIEVING LETTER',
      '',
      `To Whom It May Concern,`,
      '',
      `This is to certify that ${personName || '[Full Name]'} worked with ${company || '[Company Name]'} as ${role || '[Role Title]'} (${location || 'location'}) during the period ${compensationOrDates || '[Start Date] to [End Date]'}.`,
      '',
      highlights || `During this tenure, they contributed consistently to assigned projects, collaborated well with colleagues, and carried out their responsibilities professionally.`,
      '',
      `We wish them continued success in their future endeavors.`,
      '',
      `Sincerely,`,
      `[Authorized Signatory]`,
      `[Title], ${company || '[Company Name]'}`,
    ].join('\n');
  };

  const handleGenerate = async () => {
    if (!role.trim() && !company.trim()) {
      setError('Enter at least a company name or role title.');
      return;
    }
    setError(null);
    setLoading(true);
    const result = await runCompanyDraft('hr-docs', buildLocalHr());
    setOutput(result);
    setLoading(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(labels) as Array<keyof typeof labels>).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setDocType(k)}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold ${
                docType === k
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {labels[k]}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="Company name" value={company} onChange={setCompany} placeholder="e.g. Northwind Systems" />
          <InputField label="Role / designation" value={role} onChange={setRole} placeholder="e.g. Frontend Developer / Operations Lead" />
          {docType !== 'jd' && (
            <InputField label="Candidate / employee name" value={personName} onChange={setPersonName} placeholder="e.g. Rohan Mehta" />
          )}
          <InputField label="Location / work mode" value={location} onChange={setLocation} placeholder="e.g. Bengaluru / Remote" />
          <InputField
            label={docType === 'jd' || docType === 'offer' ? 'Compensation / stipend (optional)' : 'Tenure dates'}
            value={compensationOrDates}
            onChange={setCompensationOrDates}
            placeholder={docType === 'jd' || docType === 'offer' ? 'e.g. Rs. 8–12 LPA / Rs. 15,000/mo' : 'e.g. 01 Jan 2026 – 30 Jun 2026'}
          />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Key skills, achievements, or notes
          </span>
          <textarea
            rows={4}
            value={highlights}
            onChange={(e) => setHighlights(e.target.value)}
            placeholder={docType === 'jd' ? 'Required stack/skills, team context, interview process...' : 'Projects completed, conduct notes, or special terms...'}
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
          <span>{loading ? 'Generating...' : `Generate ${labels[docType]}`}</span>
        </button>
      </div>

      <DraftOutputPanel
        title={`Editable ${labels[docType]}`}
        placeholder="Your HR document will appear here for review, copy, or A4 PDF export."
        output={output}
        setOutput={setOutput}
        pdfTitle={`${labels[docType]} — ${role || company || 'Draft'}`}
        pdfHeader="COMMONLY — Hiring & HR Pack"
        filename={`${docType}-document.pdf`}
        onError={setError}
      />
    </div>
  );
}

/* =========================================================
   10. SOP & Team Process Builder
   ========================================================= */
export function SopProcessBuilder() {
  const [title, setTitle] = useState('');
  const [owner, setOwner] = useState('');
  const [department, setDepartment] = useState('Operations / Engineering');
  const [rawSteps, setRawSteps] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildLocalSop = () => {
    const lines = rawSteps
      .split(/\r?\n/)
      .map((s) => s.replace(/^[-*\d.)\s]+/, '').trim())
      .filter(Boolean);
    return [
      `STANDARD OPERATING PROCEDURE (SOP)`,
      `Process: ${title || '[Process Title]'}`,
      `Department: ${department || 'General'}`,
      `Owner: ${owner || '[Role / Team Lead]'}`,
      '',
      '1. Purpose',
      `Ensure ${title || 'this recurring workflow'} is completed consistently, safely, and on time by any team member.`,
      '',
      '2. Prerequisites',
      '- Required account permissions (never share passwords or OTPs).',
      '- Supporting client ticket, request form, or reference document ready.',
      '',
      '3. Step-by-Step Procedure',
      ...(lines.length > 0
        ? lines.map((line, i) => `${i + 1}. ${line}`)
        : ['1. Verify request details and owner.', '2. Execute the core task carefully.', '3. Document completion and update the stakeholder.']),
      '',
      '4. Quality Check',
      '- Double-check outputs for accuracy, privacy compliance, and completeness before marking done.',
      '',
      '5. Escalation Path',
      `- If blocked or an error occurs, notify ${owner || 'the team lead'} with screenshots and ticket ID (remove any secrets first).`,
    ].join('\n');
  };

  const handleGenerate = async () => {
    if (!title.trim() && rawSteps.trim().length < 10) {
      setError('Add a process name or a few rough steps first.');
      return;
    }
    setError(null);
    setLoading(true);
    const result = await runCompanyDraft('sop', buildLocalSop());
    setOutput(result);
    setLoading(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <InputField label="Process / SOP title" value={title} onChange={setTitle} placeholder="e.g. Onboarding a new client account" />
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="Process owner" value={owner} onChange={setOwner} placeholder="e.g. Customer Success Lead" />
          <InputField label="Department" value={department} onChange={setDepartment} placeholder="e.g. Sales, HR, QA, Finance" />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Rough steps (one per line)
          </span>
          <textarea
            rows={7}
            value={rawSteps}
            onChange={(e) => setRawSteps(e.target.value)}
            placeholder={'Confirm signed proposal and advance invoice payment\nCreate shared client workspace and kick-off doc\nAssign project lead and schedule weekly check-in\nVerify access permissions before sharing deliverables'}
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
          <span>{loading ? 'Structuring SOP...' : 'Build SOP Playbook'}</span>
        </button>
      </div>

      <DraftOutputPanel
        title="Editable SOP document"
        placeholder="Your clean, repeatable SOP with owner, steps, quality checks, and escalation path will appear here."
        output={output}
        setOutput={setOutput}
        pdfTitle={title || 'Company SOP'}
        pdfHeader="COMMONLY — SOP & Process Builder"
        filename="company-sop.pdf"
        onError={setError}
      />
    </div>
  );
}

/* =========================================================
   11. Security & Privacy Policy Kit
   ========================================================= */
export function SecurityPolicyBuilder() {
  const [template, setTemplate] = useState<'incident' | 'aup' | 'privacy'>('incident');
  const [company, setCompany] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [dataHandled, setDataHandled] = useState('Customer names, emails, and order/project records');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const templateLabel: Record<typeof template, string> = {
    incident: 'Security Incident Plan',
    aup: 'Employee Acceptable Use',
    privacy: 'Website Privacy Summary',
  };

  const buildLocalPolicy = () => {
    const org = company || '[Company Name]';
    const mail = contactEmail || '[security@company.com]';
    if (template === 'incident') {
      return [
        `SECURITY INCIDENT RESPONSE PLAN — ${org}`,
        `Security Contact: ${mail}`,
        '',
        '1. Scope & Covered Assets',
        `Production apps, databases, employee accounts, and systems handling: ${dataHandled}.`,
        '',
        '2. Immediate Steps (First Hour)',
        '- Detect & verify the issue; do not delete logs.',
        '- Contain affected accounts or revoke leaked keys/tokens immediately.',
        '- Notify internal leadership and the designated security contact.',
        '',
        '3. Investigation & Recovery',
        '- Identify root cause, affected records, and timeframe.',
        '- Restore from verified clean backups and patch the vulnerability.',
        '- Notify affected customers or regulators if required by applicable law.',
        '',
        '4. Post-Incident Review',
        '- Document timeline, root cause, and preventive controls within 48 hours.',
        '',
        'Note: Starter operational template only — not legal or certification advice.',
      ].join('\n');
    }
    if (template === 'aup') {
      return [
        `EMPLOYEE ACCEPTABLE USE NOTE — ${org}`,
        `Contact: ${mail}`,
        '',
        '1. Account & Password Hygiene',
        '- Use unique passwords and enable two-factor authentication on all work accounts.',
        '- Never share OTPs, API keys, or production credentials in chat or email.',
        '',
        '2. Handling Company & Customer Data',
        `- Treat ${dataHandled} as confidential and access only what your role requires.`,
        '- Avoid uploading private company documents to unapproved personal tools.',
        '',
        '3. Device & Software Safety',
        '- Keep operating systems and browsers updated; lock screens when away.',
        '- Report phishing emails, lost devices, or suspected leaks immediately.',
        '',
        'Note: Starter internal guideline only — customize with HR and legal counsel.',
      ].join('\n');
    }
    return [
      `PLAIN-LANGUAGE PRIVACY SUMMARY — ${org}`,
      `Privacy Contact: ${mail}`,
      '',
      '1. Information We Collect',
      `We collect only what is needed to deliver our service: ${dataHandled}.`,
      '',
      '2. How We Use It',
      '- To provide requested features, respond to support tickets, and send essential service notices.',
      '- We do not sell personal customer information to third parties.',
      '',
      '3. Data Protection & Retention',
      '- Access is restricted to authorized team members and encrypted in transit where supported.',
      '- Records are kept only as long as needed for service delivery or legal obligations.',
      '',
      '4. Your Choices',
      `- Contact ${mail} to request correction or deletion of your personal details.`,
      '',
      'Note: Plain-language starter summary only — review with a qualified lawyer before publishing.',
    ].join('\n');
  };

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    const result = await runCompanyDraft('security-policy', buildLocalPolicy());
    setOutput(result);
    setLoading(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(templateLabel) as Array<keyof typeof templateLabel>).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTemplate(k)}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold ${
                template === k
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
              }`}
            >
              {templateLabel[k]}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField label="Company name" value={company} onChange={setCompany} placeholder="e.g. Acme Software Pvt Ltd" />
          <InputField label="Contact email" value={contactEmail} onChange={setContactEmail} type="email" placeholder="security@company.com" />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
            Data / systems covered
          </span>
          <textarea
            rows={5}
            value={dataHandled}
            onChange={(e) => setDataHandled(e.target.value)}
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
          <span>{loading ? 'Preparing draft...' : `Generate ${templateLabel[template]}`}</span>
        </button>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Guidance template only — have legal counsel review before adopting formally.
        </p>
      </div>

      <DraftOutputPanel
        title={`Editable ${templateLabel[template]}`}
        placeholder="Your baseline security or privacy document will appear here."
        output={output}
        setOutput={setOutput}
        pdfTitle={`${templateLabel[template]} — ${company || 'Draft'}`}
        pdfHeader="COMMONLY — Security & Privacy Kit"
        filename={`${template}-policy.pdf`}
        onError={setError}
      />
    </div>
  );
}

/* =========================================================
   12. Weighted Vendor / SaaS / Supplier Comparison Matrix
   ========================================================= */
interface VendorOption {
  id: string;
  name: string;
  monthlyCost: string;
  scores: Record<string, number>;
}

const CRITERIA: Array<{ id: string; label: string; weight: number }> = [
  { id: 'cost', label: 'Cost value', weight: 25 },
  { id: 'reliability', label: 'Reliability & SLA', weight: 25 },
  { id: 'security', label: 'Security & privacy', weight: 20 },
  { id: 'support', label: 'Support quality', weight: 15 },
  { id: 'flexibility', label: 'Easy exit / low lock-in', weight: 15 },
];

export function VendorComparisonTool() {
  const [vendors, setVendors] = useState<VendorOption[]>([
    { id: 'v1', name: 'Option A (Current)', monthlyCost: 'Rs. 12,000', scores: { cost: 3, reliability: 4, security: 3, support: 3, flexibility: 3 } },
    { id: 'v2', name: 'Option B (Alternative)', monthlyCost: 'Rs. 15,000', scores: { cost: 4, reliability: 5, security: 4, support: 4, flexibility: 4 } },
  ]);
  const [error, setError] = useState<string | null>(null);

  const weightedScore = (v: VendorOption) =>
    CRITERIA.reduce((sum, c) => sum + ((v.scores[c.id] ?? 3) / 5) * c.weight, 0);

  const ranked = useMemo(
    () =>
      vendors
        .map((v) => ({ ...v, total: weightedScore(v) }))
        .sort((a, b) => b.total - a.total),
    [vendors]
  );

  const winner = ranked[0];

  const markdownSummary = useMemo(() => {
    const lines = [
      '## Vendor & Cost Comparison Summary',
      '',
      ...ranked.map(
        (v, idx) =>
          `${idx + 1}. **${v.name || 'Unnamed'}** — Score: **${v.total.toFixed(1)} / 100** (${v.monthlyCost || 'Cost TBD'})`
      ),
      '',
      '### Criteria Breakdown (1–5)',
      ...CRITERIA.map((c) => `- ${c.label} (${c.weight}%): ${vendors.map((v) => `${v.name}=${v.scores[c.id] ?? 3}`).join(' | ')}`),
    ];
    return lines.join('\n');
  }, [ranked, vendors]);

  const updateScore = (vendorId: string, criterionId: string, value: number) => {
    setVendors((prev) =>
      prev.map((v) =>
        v.id === vendorId ? { ...v, scores: { ...v.scores, [criterionId]: value } } : v
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-neutral-950 dark:text-white">
            Score vendors, SaaS tools, or suppliers side-by-side
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Rate each option 1 (weak) to 5 (strong). Scores auto-weight cost, reliability, security, support, and lock-in risk.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={vendors.length >= 4}
            onClick={() =>
              setVendors((prev) => [
                ...prev,
                {
                  id: `v-${Date.now()}`,
                  name: `Option ${String.fromCharCode(65 + prev.length)}`,
                  monthlyCost: '',
                  scores: { cost: 3, reliability: 3, security: 3, support: 3, flexibility: 3 },
                },
              ])
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-semibold text-neutral-900 hover:border-neutral-950 disabled:opacity-40 dark:border-neutral-800 dark:text-white dark:hover:border-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add option</span>
          </button>
          <SmallCopyButton text={markdownSummary} />
          <button
            type="button"
            onClick={async () => {
              setError(null);
              try {
                const bytes = await generateA4TextPdf({
                  headerLabel: 'COMMONLY — Vendor Comparison',
                  title: 'Vendor & Cost Decision Matrix',
                  bodyText: markdownSummary.replace(/[#*]/g, ''),
                });
                downloadBytes(bytes, 'vendor-comparison.pdf');
              } catch (err) {
                setError(err instanceof UnsupportedCharacterError ? err.message : 'PDF export failed.');
              }
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {error && <p className="text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#121212]">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800">
              <th className="p-4 text-xs font-semibold text-neutral-500 dark:text-neutral-400">Criterion</th>
              {vendors.map((v) => (
                <th key={v.id} className="p-4 align-top">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={v.name}
                      onChange={(e) =>
                        setVendors((prev) => prev.map((x) => (x.id === v.id ? { ...x, name: e.target.value } : x)))
                      }
                      aria-label="Vendor name"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs font-bold text-neutral-950 dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white"
                    />
                    {vendors.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setVendors((prev) => prev.filter((x) => x.id !== v.id))}
                        aria-label={`Remove ${v.name}`}
                        className="rounded-lg p-1.5 text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={v.monthlyCost}
                    onChange={(e) =>
                      setVendors((prev) => prev.map((x) => (x.id === v.id ? { ...x, monthlyCost: e.target.value } : x)))
                    }
                    placeholder="Cost / mo"
                    aria-label="Monthly cost"
                    className="mt-2 w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs tabular-nums text-neutral-700 dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-neutral-300"
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {CRITERIA.map((c) => (
              <tr key={c.id}>
                <td className="p-4 text-xs font-medium text-neutral-800 dark:text-neutral-200">
                  {c.label} <span className="text-neutral-500 dark:text-neutral-400">({c.weight}%)</span>
                </td>
                {vendors.map((v) => (
                  <td key={v.id} className="p-4">
                    <select
                      value={v.scores[c.id] ?? 3}
                      onChange={(e) => updateScore(v.id, c.id, Number(e.target.value))}
                      aria-label={`${c.label} score for ${v.name}`}
                      className="min-h-[38px] w-full rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 text-xs tabular-nums text-neutral-950 dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white"
                    >
                      <option value={1}>1 — Weak</option>
                      <option value={2}>2 — Below avg</option>
                      <option value={3}>3 — Adequate</option>
                      <option value={4}>4 — Strong</option>
                      <option value={5}>5 — Excellent</option>
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-neutral-950 bg-neutral-50 dark:border-white dark:bg-[#0B0B0B]">
              <td className="p-4 text-xs font-bold text-neutral-950 dark:text-white">Weighted Score</td>
              {vendors.map((v) => {
                const score = weightedScore(v);
                const isWinner = winner && v.id === winner.id;
                return (
                  <td key={v.id} className="p-4">
                    <p className="text-lg font-bold tabular-nums text-neutral-950 dark:text-white">
                      {score.toFixed(1)} <span className="text-xs font-normal text-neutral-500">/ 100</span>
                    </p>
                    {isWinner && (
                      <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                        Top match
                      </p>
                    )}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/* Shared output box */
function DraftOutputPanel({
  title,
  placeholder,
  output,
  setOutput,
  pdfTitle,
  pdfHeader,
  filename,
  onError,
}: {
  title: string;
  placeholder: string;
  output: string;
  setOutput: (val: string) => void;
  pdfTitle: string;
  pdfHeader: string;
  filename: string;
  onError: (msg: string | null) => void;
}) {
  return (
    <div className="flex flex-col space-y-3 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-neutral-950 dark:text-white">{title}</h3>
        <div className="flex items-center gap-2">
          <SmallCopyButton text={output} />
          <button
            type="button"
            disabled={!output.trim()}
            onClick={async () => {
              onError(null);
              try {
                const bytes = await generateA4TextPdf({
                  headerLabel: pdfHeader,
                  title: pdfTitle,
                  bodyText: output,
                });
                downloadBytes(bytes, filename);
              } catch (err) {
                onError(err instanceof UnsupportedCharacterError ? err.message : 'PDF export failed.');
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
        placeholder={placeholder}
        className="w-full flex-1 rounded-xl border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-950 focus:border-neutral-950 focus:bg-white focus:outline-none dark:border-neutral-800 dark:bg-[#0B0B0B] dark:text-white dark:focus:bg-[#0B0B0B] dark:focus:border-white"
      />
    </div>
  );
}
