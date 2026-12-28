import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { DemoDataMarker, SeverityTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface OnboardingPageProps {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type StepId = 'workspace' | 'github' | 'scan' | 'results';

interface RepoRow {
  id: number;
  fullName: string;
  defaultBranch: string;
  visibility: string;
  isDemo: boolean;
  lastScannedAt: string | null;
}

interface TopFindingRow {
  id: number;
  findingCode: string;
  title: string;
  severity: string;
  packageOrFile: string;
  description: string;
  remediation: string;
  isDemo: boolean;
  repoFullName?: string;
}

interface GitHubAppStatus {
  configured: boolean;
  oauthConfigured: boolean;
  appSlug: string | null;
}

const STEPS: Array<{ id: StepId; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'github', label: 'GitHub App' },
  { id: 'scan', label: 'First scan' },
  { id: 'results', label: 'Top 3 risks' },
];

export function OnboardingPage({ onNavigate, onToast }: OnboardingPageProps) {
  const { apiFetch, refreshProfile, user, activeOrg, signOutUser } = useSecurityAuth();

  const [step, setStep] = useState<StepId>(activeOrg ? 'github' : 'workspace');
  const [initializing, setInitializing] = useState(Boolean(activeOrg));

  // Step 1: Workspace creation
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('SaaS / Software');
  const [sizeBand, setSizeBand] = useState('11-50');
  const [seedDemo, setSeedDemo] = useState(false);
  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  // Step 2: GitHub App
  const [ghApp, setGhApp] = useState<GitHubAppStatus | null>(null);
  const [ghInstallCount, setGhInstallCount] = useState(0);
  const [startingInstall, setStartingInstall] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);

  // Step 3: Repo pick & scan
  const [repos, setRepos] = useState<RepoRow[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);
  const [publicRepoInput, setPublicRepoInput] = useState('');
  const [publicBranchInput, setPublicBranchInput] = useState('main');
  const [connectingRepo, setConnectingRepo] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  // Step 4: Top 3 risks
  const [topFindings, setTopFindings] = useState<TopFindingRow[]>([]);
  const [loadingFindings, setLoadingFindings] = useState(false);
  const [findingsError, setFindingsError] = useState<string | null>(null);

  const isAdmin = activeOrg?.role === 'admin';
  const isLeadOrAdmin = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';

  const loadWorkspaceProgress = useCallback(async (resumeStep = false) => {
    try {
      const [ghRes, repoRes] = await Promise.all([
        apiFetch('/api/security/integrations/github'),
        apiFetch('/api/security/repositories'),
      ]);

      let installCount = 0;
      if (ghRes.ok) {
        const ghJson = await ghRes.json();
        setGhApp(ghJson.githubApp ?? null);
        const connected = (ghJson.installations ?? []).filter(
          (i: { status?: string; isDemo?: boolean }) => i.status === 'connected' && !i.isDemo
        );
        installCount = connected.length;
        setGhInstallCount(installCount);
      }

      let repoList: RepoRow[] = [];
      if (repoRes.ok) {
        const repoJson = await repoRes.json();
        repoList = repoJson.repositories ?? [];
        setRepos(repoList);
        if (repoList.length > 0) {
          setSelectedRepoId((prev) => prev ?? repoList[0].id);
        }
      }

      if (resumeStep) {
        const hasScannedRepo = repoList.some((r) => Boolean(r.lastScannedAt));
        if (hasScannedRepo) {
          setStep('results');
        } else if (repoList.length > 0) {
          setStep('scan');
        } else if (installCount > 0) {
          setStep('scan');
        } else {
          setStep('github');
        }
      }
    } catch {
      // Keep user on current step so they can retry cleanly
    } finally {
      setInitializing(false);
    }
  }, [apiFetch]);

  const loadTopFindings = useCallback(async () => {
    setLoadingFindings(true);
    setFindingsError(null);
    try {
      const res = await apiFetch('/api/security/findings?pageSize=3');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not load your findings.');
      setTopFindings(json.findings ?? json.items ?? []);
    } catch (err) {
      setFindingsError(err instanceof Error ? err.message : 'Unable to load top risks.');
    } finally {
      setLoadingFindings(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) {
      void loadWorkspaceProgress(true);
    } else {
      setInitializing(false);
      setStep('workspace');
    }
  }, [activeOrg?.orgId, loadWorkspaceProgress]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (step === 'results' && activeOrg) {
      void loadTopFindings();
    }
  }, [step, activeOrg, loadTopFindings]);

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    setWorkspaceError(null);
    setCreatingWorkspace(true);
    try {
      const res = await apiFetch('/api/security/onboarding', {
        method: 'POST',
        body: JSON.stringify({ companyName, industry, sizeBand, seedDemo }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not create workspace.');
      await refreshProfile();
      onToast(`Workspace "${body.organisation.name}" created.`, 'success');
      if (seedDemo) {
        setStep('results');
      } else {
        setStep('github');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workspace creation failed.';
      setWorkspaceError(msg);
      onToast(msg, 'error');
    } finally {
      setCreatingWorkspace(false);
    }
  };

  const handleStartGitHubAppInstall = async () => {
    setGhError(null);
    setStartingInstall(true);
    try {
      const res = await apiFetch('/api/security/integrations/github/install-url');
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.installUrl) {
        throw new Error(json.error || 'GitHub App is not configured on the server yet.');
      }
      window.location.href = json.installUrl;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start GitHub App install.';
      setGhError(msg);
      onToast(msg, 'error');
    } finally {
      setStartingInstall(false);
    }
  };

  const handleConnectPublicRepo = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = publicRepoInput.trim();
    if (!trimmed) return;
    setScanError(null);
    setConnectingRepo(true);
    try {
      const res = await apiFetch('/api/security/repositories/connect-public', {
        method: 'POST',
        body: JSON.stringify({
          fullName: trimmed,
          defaultBranch: publicBranchInput.trim() || 'main',
          visibility: 'public',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not connect repository.');
      setPublicRepoInput('');
      await loadWorkspaceProgress(false);
      if (json.repository?.id) {
        setSelectedRepoId(json.repository.id);
      }
      onToast(`Connected ${json.repository?.fullName || trimmed}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Repository connection failed.';
      setScanError(msg);
      onToast(msg, 'error');
    } finally {
      setConnectingRepo(false);
    }
  };

  const handleRunFirstScan = async () => {
    if (!selectedRepoId) {
      setScanError('Select or connect a repository first.');
      return;
    }
    setScanError(null);
    setScanning(true);
    try {
      const res = await apiFetch(`/api/security/repositories/${selectedRepoId}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'real' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Scan could not start.');
      if (json.scanJob?.status === 'failed') {
        throw new Error(json.scanJob.errorMessage || 'The scan did not complete cleanly.');
      }
      onToast('First scan completed.', 'success');
      setStep('results');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Scan failed.';
      setScanError(msg);
      onToast(msg, 'error');
    } finally {
      setScanning(false);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#FAFAFA] px-4 py-10 dark:bg-[#090D16]">
      <div className="mx-auto w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-sm dark:border-neutral-800 dark:bg-[#0F172A]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandMark size={32} />
            <div>
              <h1 className="text-xl font-bold text-neutral-950 dark:text-white">
                {activeOrg ? `Set up ${activeOrg.orgName}` : 'Get started with Commonly'}
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Signed in as {user?.username ? `@${user.username}` : user?.email || user?.phoneNumber || 'Guest'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {activeOrg && (
              <button
                type="button"
                onClick={() => onNavigate('/security')}
                className="text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
              >
                Skip to home
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutUser().then(() => onNavigate('/'))}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Step progress */}
        <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Onboarding steps">
          {STEPS.map((s, idx) => {
            const done = idx < stepIndex || (s.id === 'workspace' && Boolean(activeOrg));
            const current = s.id === step;
            const clickable = Boolean(activeOrg) && s.id !== 'workspace';
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => clickable && setStep(s.id)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                    current
                      ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                      : done
                        ? 'border-neutral-300 bg-neutral-100 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100'
                        : 'border-neutral-200 bg-white text-neutral-400 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-500'
                  } disabled:cursor-default`}
                >
                  <span className="flex items-center gap-1.5">
                    {done && !current ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <span className="font-mono">{idx + 1}</span>
                    )}
                    <span className="truncate">{s.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {initializing ? (
          <div className="mt-8 flex items-center justify-center gap-2 py-10 text-xs text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Resuming your onboarding progress…</span>
          </div>
        ) : step === 'workspace' ? (
          <form onSubmit={handleCreateWorkspace} className="mt-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Company or engineering team name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Acme Cloud Systems"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Company type
                </label>
                <select
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                >
                  <option>SaaS / Software</option>
                  <option>Software Development Agency</option>
                  <option>IT Services & Consulting</option>
                  <option>FinTech / Payments</option>
                  <option>Enterprise Technology</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Engineering team size
                </label>
                <select
                  value={sizeBand}
                  onChange={(e) => setSizeBand(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                >
                  <option value="1-10">1 - 10 engineers</option>
                  <option value="11-50">11 - 50 engineers</option>
                  <option value="51-250">51 - 250 engineers</option>
                  <option value="250+">250+ engineers</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSeedDemo(false)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  !seedDemo
                    ? 'border-neutral-950 bg-neutral-50 dark:border-white dark:bg-neutral-900'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Building2 className="h-4 w-4 text-neutral-700 dark:text-neutral-300" />
                  {!seedDemo && <CheckCircle2 className="h-4 w-4 text-neutral-950 dark:text-white" />}
                </div>
                <p className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  Start clean (recommended)
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Connect your own GitHub repo and run your first real scan right away.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSeedDemo(true)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  seedDemo
                    ? 'border-neutral-950 bg-neutral-50 dark:border-white dark:bg-neutral-900'
                    : 'border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Sparkles className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  {seedDemo && <CheckCircle2 className="h-4 w-4 text-neutral-950 dark:text-white" />}
                </div>
                <p className="mt-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  Explore with sample data
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Adds clearly labelled DEMO repos and findings so you can try triage first.
                </p>
              </button>
            </div>

            {workspaceError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {workspaceError}
              </p>
            )}

            <button
              type="submit"
              disabled={creatingWorkspace}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              {creatingWorkspace && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Create workspace</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : step === 'github' ? (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Install the read-only GitHub App
              </h2>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Commonly requests only <strong>Contents: Read-only</strong> and <strong>Metadata: Read-only</strong> so it can scan code, read CODEOWNERS, and suggest owners from git history. It can never push code or open pull requests.
              </p>
            </div>

            {ghInstallCount > 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  {ghInstallCount} GitHub App installation{ghInstallCount === 1 ? '' : 's'} connected to this workspace.
                </p>
              </div>
            ) : ghApp && !ghApp.oauthConfigured ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  GitHub App not configured
                </p>
                <p>
                  Private repo installation requires server environment variables (`GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`). You can continue right now with any public GitHub repository.
                </p>
              </div>
            ) : !isAdmin ? (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
                Only a workspace admin can install the GitHub App. Ask your admin to connect private repos, or continue to scan a public repository.
              </div>
            ) : null}

            {ghError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {ghError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              {isAdmin && ghApp?.oauthConfigured && (
                <button
                  type="button"
                  disabled={startingInstall}
                  onClick={() => void handleStartGitHubAppInstall()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
                >
                  {startingInstall ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  <span>Install GitHub App</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStep('scan')}
                className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${
                  isAdmin && ghApp?.oauthConfigured && ghInstallCount === 0
                    ? 'border border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950'
                }`}
              >
                <span>{ghInstallCount > 0 ? 'Pick a repository' : 'Continue with a public repo'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : step === 'scan' ? (
          <div className="mt-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Pick a repository and run your first scan
              </h2>
              <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                Commonly checks dependencies and configuration issues without modifying your repository.
              </p>
            </div>

            {repos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-neutral-300 p-4 text-xs text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
                No repositories connected yet. Add a public GitHub repository below to run your first scan.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {repos.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRepoId(r.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                      selectedRepoId === r.id
                        ? 'border-neutral-950 bg-neutral-50 dark:border-white dark:bg-neutral-900'
                        : 'border-neutral-200 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white truncate">
                        <GitBranch className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                        <span className="truncate">{r.fullName}</span>
                        <DemoDataMarker isDemo={r.isDemo} />
                      </p>
                      <p className="mt-0.5 text-[11px] text-neutral-500">
                        Branch: {r.defaultBranch} · {r.visibility}
                      </p>
                    </div>
                    {selectedRepoId === r.id && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-neutral-950 dark:text-white" />
                    )}
                  </button>
                ))}
              </div>
            )}

            {isLeadOrAdmin && (
              <form onSubmit={handleConnectPublicRepo} className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900/60">
                <p className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                  Add a public GitHub repository
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={publicRepoInput}
                    onChange={(e) => setPublicRepoInput(e.target.value)}
                    placeholder="owner/repository (e.g. expressjs/express)"
                    className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                  />
                  <input
                    type="text"
                    value={publicBranchInput}
                    onChange={(e) => setPublicBranchInput(e.target.value)}
                    placeholder="main"
                    className="w-full sm:w-24 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={connectingRepo || !publicRepoInput.trim()}
                    className="rounded-lg bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                  >
                    {connectingRepo ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </form>
            )}

            {scanError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                {scanError}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={scanning || !selectedRepoId}
                onClick={() => void handleRunFirstScan()}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                <span>{scanning ? 'Scanning repository…' : 'Run first scan'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('results')}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                View results
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  Your top 3 risks in plain English
                </h2>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Start with the highest-priority finding, confirm an owner, and verify the fix with a rescan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadTopFindings()}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300"
              >
                <RefreshCw className="h-3 w-3" />
                Refresh
              </button>
            </div>

            {loadingFindings ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-neutral-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading your top risks…</span>
              </div>
            ) : findingsError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {findingsError}
              </div>
            ) : topFindings.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2 dark:border-emerald-900 dark:bg-emerald-950/40">
                <ShieldCheck className="mx-auto h-7 w-7 text-emerald-700 dark:text-emerald-300" />
                <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                  No issues found
                </p>
                <p className="text-xs text-emerald-800 dark:text-emerald-200">
                  Your workspace has no open security findings right now. You can add more repositories or open your dashboard anytime.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {topFindings.slice(0, 3).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onNavigate(`/security/findings/${f.id}` as AppRoute)}
                    className="w-full rounded-xl border border-neutral-200 bg-white p-4 text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-neutral-600"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-neutral-500">{f.findingCode}</span>
                      <SeverityTag severity={f.severity} />
                      <DemoDataMarker isDemo={f.isDemo} />
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-neutral-950 dark:text-white">{f.title}</p>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                      {f.description || f.remediation}
                    </p>
                    <p className="mt-1.5 text-[11px] font-semibold text-neutral-900 dark:text-neutral-200">
                      Next step: {f.remediation}
                    </p>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('/security')}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <span>Go to workspace home</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
