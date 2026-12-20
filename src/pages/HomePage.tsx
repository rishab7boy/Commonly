import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Bot,
  Briefcase,
  Building2,
  FileBarChart2,
  FolderGit2,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
import type { AppRoute, Language, SearchMode } from '../types/commonly';

interface HomePageProps {
  language: Language;
  onSearchProblem: (query: string, mode: SearchMode) => Promise<void>;
  isSearching: boolean;
  onNavigateWithTab: (route: AppRoute, tab?: string) => void;
  onToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'DISCOVER',
    description: 'Connect GitHub repositories or ingest Trivy and OSV-Scanner results to detect vulnerable dependencies, exposed secrets, and misconfigurations.',
  },
  {
    step: '02',
    title: 'ANALYSE',
    description: 'Use the finding-aware AI Security Assistant to translate CVEs into plain English, trace affected components, and generate safe remediation checklists.',
  },
  {
    step: '03',
    title: 'PRIORITISE',
    description: 'Score risks transparently by combining severity, active exploitation, internet exposure, environment, and business criticality.',
  },
  {
    step: '04',
    title: 'ASSIGN',
    description: 'Route findings to engineers with remediation due dates, comments, accepted-risk approvals, and complete audit trails.',
  },
  {
    step: '05',
    title: 'RESOLVE',
    description: 'Upgrade dependencies cleanly or rotate exposed credentials without unreviewed automated code mutations.',
  },
  {
    step: '06',
    title: 'VERIFY',
    description: 'Re-run isolated Trivy and OSV scans or push updates to prove issues are resolved before generating executive reports.',
  },
];

const TARGET_CUSTOMERS = [
  'Software development agencies',
  'SaaS startups',
  'IT service companies',
  'Software engineering teams',
  'Mid-sized technology companies',
  'Large enterprises',
];

const PLATFORM_CAPABILITIES = [
  {
    icon: ShieldAlert,
    kicker: 'Security Dashboard & Triage',
    title: 'Central Vulnerability Management',
    description:
      'Track open Critical/High/Medium/Low issues, exposed secrets, vulnerable dependencies, overdue remediation, and transparent health math across repositories.',
    cta: 'Open Security Dashboard',
    route: '/security' as AppRoute,
  },
  {
    icon: FolderGit2,
    kicker: 'GitHub & Scanners',
    title: 'Trivy & OSV-Scanner Pipeline',
    description:
      'Run isolated scans or upload CI JSON reports with strict secret redaction, HMAC-verified webhooks, and honest Demonstration Mode separation.',
    cta: 'Explore Repositories',
    route: '/security/repositories' as AppRoute,
  },
  {
    icon: Bot,
    kicker: 'Grounded AI Remediation',
    title: 'AI Security Assistant',
    description:
      'Ask why a CVE matters, which version fixes it, and how to verify remediation—strictly grounded on your organisation findings.',
    cta: 'Open AI Assistant',
    route: '/security/assistant' as AppRoute,
  },
  {
    icon: FileBarChart2,
    kicker: 'Executive Reporting',
    title: 'Audit-Ready Security Reports',
    description:
      'Generate A4 PDF and JSON snapshots distinguishing verified production scans from sample data, alongside RBAC audit logs.',
    cta: 'View Security Reports',
    route: '/security/reports' as AppRoute,
  },
  {
    icon: Briefcase,
    kicker: 'Software Company Operations',
    title: '12 Company Workflow Solvers',
    description:
      'Draft PRDs, API briefs, release checklists, client invoices, SOW proposals, incident postmortems, NDA breakdowns, and vendor matrices.',
    cta: 'Open Business Workspace',
    route: '/workspace' as AppRoute,
    tab: 'invoice',
  },
  {
    icon: Wand2,
    kicker: 'Smart Forms & Document Tools',
    title: 'Form Auto-Fill & Browser Tools',
    description:
      'Pre-fill vendor onboarding or fillable PDFs on your behalf while flagging credentials blank, plus merge/compress PDFs locally.',
    cta: 'Open Auto-Fill Assistant',
    route: '/forms' as AppRoute,
    tab: 'assistant',
  },
];

export function HomePage({
  onSearchProblem,
  isSearching,
  onNavigateWithTab,
  onToast,
}: HomePageProps) {
  const { firebaseUser } = useSecurityAuth();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="animate-fade-up">
      {/* Hero Section: Commonly Security */}
      <section className="web-hero-bg relative overflow-hidden border-b border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto max-w-6xl px-4 pt-14 pb-14 sm:px-6 sm:pt-20 sm:pb-16">
          <div className="max-w-3xl space-y-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#E11D48] dark:text-[#FB7185]">
              COMMONLY SECURITY · AI-POWERED RISK MANAGEMENT
            </p>
            <h1 className="text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl md:text-[3.4rem] md:leading-[1.08] [text-wrap:balance] dark:text-white">
              Know your risks. Fix them before they become incidents.
            </h1>
            <p className="text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-300">
              Commonly is a unified security intelligence platform that helps software companies discover security vulnerabilities, monitor repositories, understand issues with AI, assign remediation tasks, and verify fixes—even without a large dedicated security team.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateWithTab(firebaseUser ? '/security' : '/auth')}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white whitespace-nowrap hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>{firebaseUser ? 'Open Security Dashboard' : 'Launch Security Workspace'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateWithTab('/workspace', 'prd')}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 whitespace-nowrap hover:border-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:hover:border-white"
              >
                <Briefcase className="h-4 w-4" aria-hidden="true" />
                <span>Company Ops Tools</span>
              </button>
            </div>
          </div>

          {/* Real Architecture Summary Strip (Zero fabricated upload/student counters) */}
          <div className="mt-12 grid gap-4 border-t border-neutral-200 pt-8 sm:grid-cols-3 dark:border-neutral-800">
            <div>
              <p className="font-mono text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Trivy + OSV
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Normalized CVE, exposed secret & IaC scanning
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Multi-Tenant RBAC
              </p>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Strict organisation isolation with Admin & Developer roles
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

      {/* Core Workflow: DISCOVER -> ANALYSE -> PRIORITISE -> ASSIGN -> RESOLVE -> VERIFY */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
            End-to-End Security Lifecycle
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            DISCOVER → ANALYSE → PRIORITISE → ASSIGN → RESOLVE → VERIFY
          </h2>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WORKFLOW_STAGES.map((stage) => (
            <div
              key={stage.step}
              className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]"
            >
              <p className="font-mono text-xs font-bold text-neutral-400">{stage.step}</p>
              <h3 className="mt-2 text-base font-bold text-neutral-950 dark:text-white">
                {stage.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                {stage.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Platform & Company Operations Modules */}
      <section className="border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0C1220]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
                Built for modern software companies
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Security intelligence paired with Commonly’s day-to-day company execution suite.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {TARGET_CUSTOMERS.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 dark:border-neutral-800 dark:bg-[#0F172A] dark:text-neutral-300"
                >
                  <Building2 className="h-3 w-3 text-neutral-400" />
                  <span>{c}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORM_CAPABILITIES.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.title}
                  type="button"
                  onClick={() => onNavigateWithTab(mod.route, mod.tab)}
                  className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 text-left transition-colors hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#0F172A] dark:hover:border-white"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                        {mod.kicker}
                      </span>
                      <Icon className="h-4 w-4 text-neutral-400" />
                    </div>
                    <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {mod.description}
                    </p>
                  </div>
                  <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
                    <span>{mod.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Quick Company Operations & Document Finder */}
      <section className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0A0A0A]">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
          <div className="space-y-2">
            <h2 className="text-xl font-bold tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
              Need a company doc, invoice, PRD, or form auto-fill right now?
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Describe an operational task below and Commonly routes straight to the working tool.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Write a PRD & API spec, create a client GST invoice, or auto-fill a vendor form..."
                className="flex-1 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
              >
                {isSearching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" />
                )}
                <span>{isSearching ? 'Routing...' : 'Find Tool'}</span>
              </button>
            </div>
            {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          </form>
        </div>
      </section>

      {/* Final section: Watch Intro Video (preserved as requested) */}
      <section className="border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0E0E0E]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:flex-row sm:items-center sm:px-6">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
              42-second vertical intro
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              Watch how COMMONLY works
            </h2>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              See the full story and download the vertical 1080×1920 MP4 with music.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateWithTab('/intro')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Watch intro video</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
