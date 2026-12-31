import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  Bot,
  Briefcase,
  Building2,
  Calculator,
  Check,
  Clock,
  FileBarChart2,
  FileText,
  FolderGit2,
  Loader2,
  Play,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wand2,
  X,
} from 'lucide-react';
import { CinematicReveal, usePointerSpotlight } from '../components/CinematicMotion';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
import {
  clearRecentTools,
  formatRelativeTime,
  loadPinnedToolIds,
  loadRecentTools,
  togglePinnedToolId,
  type RecentToolEntry,
} from '../utils/recentTools';
import type { AppRoute, Language, SearchMode } from '../types/commonly';

interface HomePageProps {
  language: Language;
  onSearchProblem: (query: string, mode: SearchMode) => Promise<void>;
  isSearching: boolean;
  onNavigateWithTab: (route: AppRoute, tab?: string) => void;
  onToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface WorkflowStage {
  step: string;
  label: string;
  title: string;
  summary: string;
  checklist: string[];
  ctaLabel: string;
  route: AppRoute;
}

const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    step: '01',
    label: 'DISCOVER',
    title: 'Connect repositories and bring issues into one queue',
    summary:
      'Link GitHub repositories or ingest Trivy and OSV-Scanner JSON output to surface vulnerable packages, exposed secrets, and configuration issues automatically.',
    checklist: [
      'Connect repositories via GitHub App or upload CI JSON reports',
      'Separate verified live scan data from sample demonstration records',
      'Flag exposed credentials immediately without printing raw secrets',
    ],
    ctaLabel: 'Open Repositories',
    route: '/security/repositories',
  },
  {
    step: '02',
    label: 'ANALYSE',
    title: 'Understand what each issue actually means in plain English',
    summary:
      'Use the finding-aware AI Assistant to translate advisories into practical context, trace affected components, and generate safe remediation checklists.',
    checklist: [
      'Context-redacted prompts strip credentials before analysis runs',
      'Traces exact package versions and upgrade targets without inventing CVEs',
      'Explains impact clearly for both engineers and non-technical leads',
    ],
    ctaLabel: 'Open AI Assistant',
    route: '/security/assistant',
  },
  {
    step: '03',
    label: 'PRIORITISE',
    title: 'Focus engineering time on issues with real exposure',
    summary:
      'Score risks transparently by combining severity, active exploitation, internet exposure, environment, and business criticality.',
    checklist: [
      'Filter findings by Critical, High, Medium, Low, or overdue due dates',
      'Compare production repositories against internal tooling cleanly',
      'Document rationale when accepting risk temporarily',
    ],
    ctaLabel: 'Review Findings',
    route: '/security/findings',
  },
  {
    step: '04',
    label: 'ASSIGN',
    title: 'Route ownership with due dates and audit trails',
    summary:
      'Assign issues to engineers with remediation due dates, comments, accepted-risk approvals, and complete workspace audit trails.',
    checklist: [
      'Role-based access control for Admins and Developers',
      'Track remediation comments and approval decisions in one thread',
      'Keep multi-tenant organisation data strictly isolated',
    ],
    ctaLabel: 'Manage Team',
    route: '/security/team',
  },
  {
    step: '05',
    label: 'RESOLVE',
    title: 'Fix dependencies cleanly with full team review',
    summary:
      'Upgrade dependencies cleanly or rotate exposed credentials without unreviewed automated code mutations.',
    checklist: [
      'Actionable remediation checklists per finding type',
      'Side-by-side status tracking across open and in-progress items',
      'Pair technical fixes with incident postmortems in Business Workspace',
    ],
    ctaLabel: 'Open Business Workspace',
    route: '/workspace',
  },
  {
    step: '06',
    label: 'VERIFY',
    title: 'Re-run scans to prove fixes before sharing reports',
    summary:
      'Re-run isolated Trivy and OSV scans or push updates to prove issues are resolved before generating executive A4 PDF and JSON reports.',
    checklist: [
      'Historical scan log comparing resolved vs newly introduced items',
      'A4 PDF and JSON report exports ready for leadership and audits',
      'Clearly labels verified live runs versus demonstration mode snapshots',
    ],
    ctaLabel: 'Open Reports',
    route: '/security/reports',
  },
];

type CapabilityCategory = 'all' | 'workspace' | 'operations' | 'forms' | 'files';

interface CapabilityItem {
  id: string;
  category: Exclude<CapabilityCategory, 'all'>;
  categoryLabel: string;
  icon: typeof ShieldCheck;
  title: string;
  description: string;
  meta: string;
  cta: string;
  route: AppRoute;
  tab?: string;
  keywords: string;
}

const CAPABILITIES: CapabilityItem[] = [
  {
    id: 'cap-dashboard',
    category: 'workspace',
    categoryLabel: 'Workspace',
    icon: ShieldCheck,
    title: 'Central Risk Dashboard',
    description:
      'Track open Critical/High/Medium/Low issues, exposed secrets, vulnerable dependencies, overdue remediation, and health math across repositories.',
    meta: 'Triage · RBAC',
    cta: 'Open Dashboard',
    route: '/security',
    keywords: 'risk dashboard triage vulnerabilities overview health rbac',
  },
  {
    id: 'cap-scam-check',
    category: 'files',
    categoryLabel: 'Safety',
    icon: ShieldAlert,
    title: 'ScamCheck (EN / हिन्दी)',
    description:
      'Paste a suspicious SMS or WhatsApp message to spot warning signs and plain reasons inside your browser, with 1930 and cybercrime.gov.in links.',
    meta: 'Browser-only · Free',
    cta: 'Open ScamCheck',
    route: '/scam-check',
    keywords: 'scamcheck scam fraud phishing sms whatsapp 1930 dhoka thagi farzi hindi',
  },
  {
    id: 'cap-repos',
    category: 'workspace',
    categoryLabel: 'Workspace',
    icon: FolderGit2,
    title: 'Trivy & OSV-Scanner Pipeline',
    description:
      'Run isolated scans or upload CI JSON reports with strict secret redaction, HMAC-verified webhooks, and honest Demonstration Mode separation.',
    meta: 'GitHub · Scanners',
    cta: 'Explore Repositories',
    route: '/security/repositories',
    keywords: 'github repos trivy osv scanner ci webhook json',
  },
  {
    id: 'cap-assistant',
    category: 'workspace',
    categoryLabel: 'Workspace',
    icon: Bot,
    title: 'Grounded AI Assistant',
    description:
      'Ask why an advisory matters, which version fixes it, and how to verify remediation—strictly grounded on your organisation findings.',
    meta: 'Redacted context',
    cta: 'Open AI Assistant',
    route: '/security/assistant',
    keywords: 'ai assistant cve fix remediation explain',
  },
  {
    id: 'cap-reports',
    category: 'operations',
    categoryLabel: 'Operations',
    icon: FileBarChart2,
    title: 'Audit-Ready Reports',
    description:
      'Generate A4 PDF and JSON snapshots distinguishing verified production scans from sample data, alongside RBAC audit logs.',
    meta: 'PDF · JSON',
    cta: 'View Reports',
    route: '/security/reports',
    keywords: 'reports pdf json export audit executive summary',
  },
  {
    id: 'cap-business',
    category: 'operations',
    categoryLabel: 'Operations',
    icon: Briefcase,
    title: '12 Company Workflow Solvers',
    description:
      'Draft PRDs, API briefs, release checklists, client invoices, SOW proposals, incident postmortems, NDA breakdowns, and vendor matrices.',
    meta: '12 templates',
    cta: 'Open Business Workspace',
    route: '/workspace',
    tab: 'prd',
    keywords: 'prd api invoice proposal sow nda postmortem release checklist business',
  },
  {
    id: 'cap-autofill',
    category: 'forms',
    categoryLabel: 'Forms',
    icon: Wand2,
    title: 'Form Auto-Fill Assistant',
    description:
      'Pre-fill vendor onboarding or fillable PDFs on your behalf while flagging credentials blank, using a saved non-sensitive browser profile.',
    meta: 'Browser-local',
    cta: 'Open Auto-Fill',
    route: '/forms',
    tab: 'assistant',
    keywords: 'form autofill auto-fill vendor onboarding pdf acroform',
  },
  {
    id: 'cap-docs',
    category: 'forms',
    categoryLabel: 'Forms',
    icon: FileText,
    title: 'Documents & Letters',
    description:
      'Build clean resumes, formal applications, and structured letters with live preview and instant print-ready A4 PDF export.',
    meta: 'Live preview',
    cta: 'Open Documents',
    route: '/documents',
    tab: 'resume',
    keywords: 'resume letter application document pdf builder',
  },
  {
    id: 'cap-files',
    category: 'files',
    categoryLabel: 'File Tools',
    icon: FileText,
    title: 'Browser File & PDF Utilities',
    description:
      'Convert images to PDF, merge documents, compress files, and handle everyday format conversions entirely inside your browser.',
    meta: 'No upload required',
    cta: 'Open File Tools',
    route: '/tools',
    tab: 'img-to-pdf',
    keywords: 'pdf merge compress image to pdf convert browser local',
  },
  {
    id: 'cap-calcs',
    category: 'files',
    categoryLabel: 'File Tools',
    icon: Calculator,
    title: 'Calculators & Planners',
    description:
      'Plan targets, check percentages, track schedules, and organize upcoming deadlines with fast instant calculators.',
    meta: 'Instant math',
    cta: 'Open Planners',
    route: '/calculators',
    tab: 'target',
    keywords: 'calculator planner cgpa sgpa percentage attendance schedule',
  },
];

const CATEGORY_TABS: Array<{ id: CapabilityCategory; label: string }> = [
  { id: 'all', label: 'All capabilities' },
  { id: 'workspace', label: 'Core workspace' },
  { id: 'operations', label: 'Company ops' },
  { id: 'forms', label: 'Forms & docs' },
  { id: 'files', label: 'File tools' },
];

const QUICK_STARTERS = [
  'Is this message a scam?',
  'Write a PRD & API brief',
  'Create a client GST invoice',
  'Auto-fill a vendor PDF form',
];

const TARGET_CUSTOMERS = [
  'Software development agencies',
  'SaaS startups',
  'IT service companies',
  'Software engineering teams',
  'Mid-sized technology companies',
  'Large enterprises',
];

export function HomePage({
  language,
  onSearchProblem,
  isSearching,
  onNavigateWithTab,
  onToast,
}: HomePageProps) {
  const { firebaseUser } = useSecurityAuth();
  const heroSpotlight = usePointerSpotlight();
  const cardSpotlight = usePointerSpotlight();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [activeCategory, setActiveCategory] = useState<CapabilityCategory>('all');
  const [toolFilter, setToolFilter] = useState('');
  const [recentTools, setRecentTools] = useState<RecentToolEntry[]>([]);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  useEffect(() => {
    setRecentTools(loadRecentTools());
    setPinnedIds(loadPinnedToolIds());
  }, []);

  const activeStage = WORKFLOW_STAGES[activeStageIdx] ?? WORKFLOW_STAGES[0];

  const filteredCapabilities = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    const list = CAPABILITIES.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (!q) return true;
      return `${item.title} ${item.description} ${item.categoryLabel} ${item.keywords}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      const aPinned = pinnedIds.includes(a.id) ? 0 : 1;
      const bPinned = pinnedIds.includes(b.id) ? 0 : 1;
      return aPinned - bPinned;
    });
  }, [activeCategory, toolFilter, pinnedIds]);

  const handleTogglePin = (id: string, title: string) => {
    const next = togglePinnedToolId(id);
    setPinnedIds(next);
    const nowPinned = next.includes(id);
    onToast?.(nowPinned ? `Pinned ${title}` : `Unpinned ${title}`, 'info');
  };

  const handleClearRecent = () => {
    clearRecentTools();
    setRecentTools([]);
    onToast?.('Cleared recently opened items.', 'info');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError('Describe a company workflow or operational task before searching.');
      onToast?.('Please describe a task first.', 'error');
      return;
    }
    setError(null);
    await onSearchProblem(trimmed, 'auto');
  };

  const handleStarterClick = async (promptText: string) => {
    setQuery(promptText);
    setError(null);
    await onSearchProblem(promptText, 'auto');
  };

  return (
    <div>
      {/* Hero Section: Original halftone crimson + cobalt aesthetic with subtle cinematic lighting */}
      <section
        {...heroSpotlight}
        className="web-hero-bg relative overflow-hidden border-b-2 border-neutral-950 dark:border-neutral-800"
      >
        {/* Subtle ambient atmospheric light drift (strictly behind content) */}
        <div
          aria-hidden="true"
          className="cinematic-orb-a pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-[#2563EB]/10 blur-3xl dark:bg-[#2563EB]/20"
        />
        <div
          aria-hidden="true"
          className="cinematic-orb-b pointer-events-none absolute -bottom-36 -left-24 h-80 w-80 rounded-full bg-[#E11D48]/8 blur-3xl dark:bg-[#E11D48]/18"
        />
        <div
          aria-hidden="true"
          className="cinematic-hero-spotlight pointer-events-none absolute inset-0"
        />

        <div className="relative z-10 mx-auto max-w-6xl px-4 pt-14 pb-14 sm:px-6 sm:pt-20 sm:pb-16">
          <div className="max-w-3xl space-y-5">
            <p className="cinematic-hero-step cinematic-hero-step-1 text-xs font-extrabold uppercase tracking-[0.14em] text-[#E11D48] dark:text-[#FB7185]">
              COMMONLY · FREE FOR STARTUP TEAMS
            </p>
            <h1 className="cinematic-hero-step cinematic-hero-step-2 text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl md:text-[3.4rem] md:leading-[1.08] [text-wrap:balance] dark:text-white">
              Know your risks. Assign one owner. Prove every fix.
            </h1>
            <p className="cinematic-hero-step cinematic-hero-step-3 text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-300">
              Connect a repository to see every security risk clearly, focus on what matters first, assign one named owner, and keep the proof when a clean rescan verifies the fix. Everything is free to use—with zero paywalls or hidden tiers.
            </p>

            <div className="cinematic-hero-step cinematic-hero-step-4 flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateWithTab(firebaseUser ? '/security/repositories' : '/auth')}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <FolderGit2 className="h-4 w-4" aria-hidden="true" />
                <span>Connect GitHub free</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateWithTab('/trust')}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-950 whitespace-nowrap transition-colors hover:border-neutral-400 hover:bg-neutral-50 active:scale-[0.985] dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:bg-neutral-900"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>How we protect data</span>
              </button>
            </div>

            {/* Integrated Task Finder with focus shimmer rail */}
            <div className="cinematic-hero-step cinematic-hero-step-5 pt-4">
              <div className="cinematic-search-glow">
              <form onSubmit={handleSubmit} className="search-glass-shell relative z-10 flex items-center gap-2 rounded-2xl p-2">
                <Search className="ml-2.5 h-4 w-4 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Describe a task — e.g. write a PRD, client invoice, or auto-fill a vendor PDF..."
                  aria-label="Describe a task to find the right tool"
                  className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-neutral-950 placeholder:text-neutral-500 focus:outline-none dark:text-white dark:placeholder:text-neutral-400"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white transition-colors hover:bg-[#E11D48] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#E11D48]"
                >
                  {isSearching ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{isSearching ? 'Routing...' : 'Find Tool'}</span>
                </button>
              </form>
              </div>

              {error && (
                <p className="mt-2 text-xs font-semibold text-[#E11D48] dark:text-[#FB7185]">
                  {error}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  Quick try:
                </span>
                {QUICK_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void handleStarterClick(starter)}
                    className="cartoon-chip rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-200"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grounded Architecture Summary Strip */}
          <div className="mt-12 grid gap-4 border-t border-neutral-200 pt-8 sm:grid-cols-3 dark:border-neutral-800">
            <div>
              <p className="font-mono text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Trivy + OSV
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Normalized CVE, exposed secret &amp; IaC scanning
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Multi-Tenant RBAC
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Strict organisation isolation with Admin &amp; Developer roles
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Redacted AI Context
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Credentials stripped before analysis · never invents CVEs
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Jump back in: Real localStorage recent visits (only shown when populated) */}
      {recentTools.length > 0 && (
        <section className="border-b border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0C1220]">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jump back in</span>
              </div>
              <button
                type="button"
                onClick={handleClearRecent}
                className="text-xs font-semibold text-neutral-500 transition-colors hover:text-[#E11D48] dark:text-neutral-400 dark:hover:text-[#FB7185]"
              >
                Clear history
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {recentTools.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onNavigateWithTab(entry.route, entry.tab)}
                  className="cartoon-pop flex items-center justify-between gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-left dark:border-neutral-700 dark:bg-[#0F172A]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-neutral-950 dark:text-white">
                      {entry.label}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-neutral-500 tabular-nums dark:text-neutral-400">
                      {formatRelativeTime(entry.visitedAt)}
                    </p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#E11D48] dark:text-[#FB7185]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured Tool: ScamCheck */}
      <section className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#090D16]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="rounded-2xl border border-neutral-300 bg-neutral-50 p-6 sm:p-8 dark:border-neutral-700 dark:bg-[#0F172A]">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-2.5">
                <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#E11D48] dark:text-[#FB7185]">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {language === 'hi'
                      ? 'विशेष टूल · केवल ब्राउज़र में जाँच'
                      : 'Featured Tool · Browser-only check'}
                  </span>
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
                  {language === 'hi'
                    ? 'ScamCheck: संदिग्ध SMS या WhatsApp संदेश जाँचें'
                    : 'ScamCheck: check a suspicious SMS or WhatsApp message'}
                </h2>
                <p className="text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
                  {language === 'hi'
                    ? 'जवाब देने या लिंक खोलने से पहले जोखिम स्कोर, चेतावनी संकेत, आम स्कैम गाइड और आगे के कदम अंग्रेज़ी और हिंदी में देखें। ScamCheck पेज पर संदेश केवल आपके डिवाइस पर जाँचा जाता है।'
                    : 'See a risk score, matched warning signs, scoring breakdown, and next steps in English and Hindi before you click or reply. Messages pasted on the ScamCheck page are checked privately on your device.'}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigateWithTab('/scam-check')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                >
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>{language === 'hi' ? 'ScamCheck खोलें' : 'Open ScamCheck'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateWithTab('/trust')}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 whitespace-nowrap transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:border-white"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>{language === 'hi' ? 'गोपनीयता विवरण' : 'Privacy details'}</span>
                </button>
              </div>
            </div>

            <div className="mt-6 grid gap-3 border-t border-neutral-200 pt-6 sm:grid-cols-3 dark:border-neutral-800">
              <div>
                <p className="text-xs font-bold text-neutral-950 dark:text-white">
                  {language === 'hi' ? 'अंग्रेज़ी + हिंदी + हिंग्लिश' : 'English + Hindi + Hinglish'}
                </p>
                <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {language === 'hi'
                    ? 'OTP, KYC धमकी, इनाम और संदिग्ध लिंक के लिए तय नियम।'
                    : 'Fixed phrase rules and link checks for OTP, KYC, threats, and prizes.'}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-neutral-950 dark:text-white">
                  {language === 'hi' ? 'ScamCheck पेज पर कोई अपलोड नहीं' : 'Private on the ScamCheck page'}
                </p>
                <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {language === 'hi'
                    ? 'वहाँ पेस्ट किया गया संदेश सर्वर, डेटाबेस या localStorage में नहीं जाता।'
                    : 'Messages pasted there stay in browser memory — never saved or sent.'}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold text-neutral-950 dark:text-white">
                  {language === 'hi' ? 'हेल्पलाइन: 1930 · cybercrime.gov.in' : 'Helpline: 1930 · cybercrime.gov.in'}
                </p>
                <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {language === 'hi'
                    ? 'कम स्कोर का मतलब यह नहीं है कि संदेश सुरक्षित है।'
                    : 'A low score does not mean a message is safe.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 6-Stage Lifecycle Switcher */}
      <CinematicReveal>
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
            End-to-End Lifecycle
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            DISCOVER → ANALYSE → PRIORITISE → ASSIGN → RESOLVE → VERIFY
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Workflow stages"
          className="no-scrollbar mt-7 flex flex-nowrap gap-2 overflow-x-auto pb-2"
        >
          {WORKFLOW_STAGES.map((stage, idx) => {
            const active = idx === activeStageIdx;
            return (
              <button
                key={stage.step}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveStageIdx(idx)}
                className={`cartoon-chip inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold whitespace-nowrap ${
                  active
                    ? 'border-[#E11D48] bg-[#E11D48] text-white dark:border-[#FB7185] dark:bg-[#E11D48]'
                    : 'border-neutral-300 bg-white text-neutral-800 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-200'
                }`}
              >
                <span className="font-mono tabular-nums opacity-80">{stage.step}</span>
                <span>{stage.label}</span>
              </button>
            );
          })}
        </div>

        <div
          key={activeStage.step}
          role="tabpanel"
          className="cartoon-card animate-fade-up mt-4 grid gap-8 rounded-2xl border border-neutral-300 bg-white p-6 sm:p-8 lg:grid-cols-12 lg:items-center dark:border-neutral-700 dark:bg-[#0F172A]"
        >
          <div className="space-y-4 lg:col-span-6">
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#E11D48] tabular-nums dark:text-[#FB7185]">
              Stage {activeStage.step} / 06 · {activeStage.label}
            </p>
            <h3 className="text-xl font-bold tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
              {activeStage.title}
            </h3>
            <p className="text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
              {activeStage.summary}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onNavigateWithTab(activeStage.route)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <span>{activeStage.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t border-neutral-200 pt-6 lg:col-span-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8 dark:border-neutral-800">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
              Included in this stage
            </p>
            <ul className="space-y-3">
              {activeStage.checklist.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300"
                >
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48] dark:text-[#FB7185]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      </CinematicReveal>

      {/* Filterable & Pinnable Platform Modules */}
      <section className="border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0C1220]">
        <CinematicReveal className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#E11D48] dark:text-[#FB7185]">
                Platform &amp; Tools
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
                Built for modern software companies
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Filter by category, search by keyword, or bookmark frequent tools to keep them pinned first.
              </p>
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={toolFilter}
                onChange={(e) => setToolFilter(e.target.value)}
                placeholder="Filter tools..."
                aria-label="Filter platform tools"
                className="min-h-[42px] w-full rounded-xl border border-neutral-300 bg-white pr-9 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-[#1D4ED8] focus:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-[#60A5FA]"
              />
              {toolFilter && (
                <button
                  type="button"
                  onClick={() => setToolFilter('')}
                  aria-label="Clear filter"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`cartoon-chip rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap ${
                    active
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-[#60A5FA] dark:bg-[#2563EB] dark:text-white'
                      : 'border-neutral-300 bg-white text-neutral-800 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {filteredCapabilities.length === 0 ? (
            <div className="mt-7 rounded-2xl border-2 border-dashed border-neutral-300 bg-white p-10 text-center dark:border-neutral-700 dark:bg-[#0F172A]">
              <p className="text-sm font-bold text-neutral-950 dark:text-white">
                No tools match “{toolFilter}”.
              </p>
              <button
                type="button"
                onClick={() => {
                  setToolFilter('');
                  setActiveCategory('all');
                }}
                className="cartoon-pop mt-4 inline-flex min-h-[38px] items-center rounded-xl bg-neutral-950 px-4 text-xs font-bold text-white dark:bg-white dark:text-neutral-950"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCapabilities.map((mod) => {
                const Icon = mod.icon;
                const isPinned = pinnedIds.includes(mod.id);
                return (
                  <article
                    key={mod.id}
                    {...cardSpotlight}
                    className="cartoon-card cinematic-card-sheen flex flex-col justify-between rounded-2xl border border-neutral-300 bg-white p-6 dark:border-neutral-700 dark:bg-[#0F172A]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                          {mod.categoryLabel} · {mod.meta}
                        </span>
                        <div className="flex items-center gap-1">
                          <Icon className="h-4 w-4 text-neutral-400" aria-hidden="true" />
                          <button
                            type="button"
                            onClick={() => handleTogglePin(mod.id, mod.title)}
                            aria-label={isPinned ? `Unpin ${mod.title}` : `Pin ${mod.title}`}
                            title={isPinned ? 'Unpin shortcut' : 'Pin to top'}
                            className={`rounded-lg p-1.5 transition-colors ${
                              isPinned
                                ? 'text-[#E11D48] dark:text-[#FB7185]'
                                : 'text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                            }`}
                          >
                            <Bookmark
                              className="h-3.5 w-3.5"
                              fill={isPinned ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                        {mod.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {mod.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateWithTab(mod.route, mod.tab)}
                      className="mt-5 inline-flex items-center gap-1.5 self-start text-xs font-bold text-neutral-950 hover:text-[#E11D48] dark:text-white dark:hover:text-[#FB7185]"
                    >
                      <span>{mod.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {/* Target customers strip */}
          <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-7 dark:border-neutral-800">
            {TARGET_CUSTOMERS.map((customer) => (
              <span
                key={customer}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-700 dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-300"
              >
                <Building2 className="h-3 w-3 text-[#E11D48] dark:text-[#FB7185]" aria-hidden="true" />
                <span>{customer}</span>
              </span>
            ))}
          </div>
        </CinematicReveal>
      </section>

      {/* Final section: Watch Intro Video (preserved as requested) */}
      <section className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#090D16]">
        <CinematicReveal className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:flex-row sm:items-center sm:px-6">
          <div className="max-w-xl space-y-2">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-500 tabular-nums dark:text-neutral-400">
              42-second vertical intro
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              Watch how COMMONLY works
            </h2>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              See the full story and download the vertical 1080×1920 MP4 with music.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigateWithTab('/intro')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 active:scale-[0.985] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Watch intro video</span>
            </button>
          </div>
        </CinematicReveal>
      </section>
    </div>
  );
}
