import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FolderGit2,
  Loader2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { DemoDataMarker } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface RepoItem {
  id: number;
  name: string;
  fullName: string;
  defaultBranch: string;
  visibility: string;
  environment: string;
  internetExposed: boolean;
  businessCriticality: string;
  isDemo: boolean;
  lastScanAt: string | null;
  openCounts: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

interface GitHubRepoItem {
  fullName: string;
  name: string;
  defaultBranch: string;
  visibility: 'public' | 'private';
  language: string | null;
  updatedAt: string | null;
  description: string | null;
}

export function RepositoriesPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const {
    apiFetch,
    activeOrg,
    githubAccessToken,
    githubUserId,
    connectGithubRepos,
    clearGithubAccessToken,
  } = useSecurityAuth();
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [branch, setBranch] = useState('main');
  const [env, setEnv] = useState('production');
  const [criticality, setCriticality] = useState('high');
  const [internetExposed, setInternetExposed] = useState(true);
  const [quickRepoInput, setQuickRepoInput] = useState('');
  const [quickScanning, setQuickScanning] = useState(false);
  const [clearingSample, setClearingSample] = useState(false);
  const [busyRepoId, setBusyRepoId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Connected GitHub account repositories
  const [ghLogin, setGhLogin] = useState<string | null>(null);
  const [ghIncludesPrivate, setGhIncludesPrivate] = useState(false);
  const [ghRepos, setGhRepos] = useState<GitHubRepoItem[]>([]);
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  const [ghFilter, setGhFilter] = useState('');
  const [ghScanningFullName, setGhScanningFullName] = useState<string | null>(null);
  const [ghAppStatus, setGhAppStatus] = useState<{
    configured: boolean;
    oauthConfigured: boolean;
    appSlug: string | null;
  } | null>(null);
  const [installingApp, setInstallingApp] = useState(false);

  const isAdmin = activeOrg?.role === 'admin';

  const loadRepos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/security/repositories');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load repositories.');
      setRepos(json.repositories ?? []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error loading repositories.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onToast]);

  useEffect(() => {
    if (!activeOrg) return;
    void loadRepos();
    void (async () => {
      try {
        const res = await apiFetch('/api/security/integrations/github');
        if (res.ok) {
          const json = await res.json();
          if (json.githubApp) {
            setGhAppStatus({
              configured: Boolean(json.githubApp.configured),
              oauthConfigured: Boolean(json.githubApp.oauthConfigured),
              appSlug: json.githubApp.appSlug || null,
            });
          }
        }
      } catch {
        // leave null
      }
    })();

    // Surface redirect status from /api/integrations/github/callback
    const params = new URLSearchParams(window.location.search);
    const ghResult = params.get('github');
    if (ghResult) {
      if (ghResult === 'connected') {
        const count = params.get('count') || '0';
        onToast(`GitHub App verified and connected (${count} repositor${count === '1' ? 'y' : 'ies'} linked).`, 'success');
      } else if (ghResult === 'verify_required') {
        onToast('Verification state was missing or expired. Nothing was linked—please start the install flow again as an admin.', 'error');
      } else if (ghResult === 'already_claimed') {
        onToast('That GitHub App installation is already linked to another workspace.', 'error');
      } else if (ghResult === 'forbidden') {
        onToast('Only a workspace admin can link a GitHub App installation.', 'error');
      } else {
        onToast('Could not complete GitHub App verification. Please retry.', 'error');
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [activeOrg, apiFetch, loadRepos, onToast]);

  const handleStartGitHubAppInstall = async () => {
    setInstallingApp(true);
    try {
      const res = await apiFetch('/api/security/integrations/github/install-url');
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.installUrl) {
        throw new Error(json.error || 'GitHub App is not configured on the server yet.');
      }
      window.location.assign(json.installUrl);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not start GitHub App install.', 'error');
    } finally {
      setInstallingApp(false);
    }
  };

  const handleConnectPublic = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/security/repositories/connect-public', {
        method: 'POST',
        body: JSON.stringify({
          fullName: repoInput,
          defaultBranch: branch,
          environment: env,
          businessCriticality: criticality,
          internetExposed,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add repository.');
      onToast(`Connected ${json.repository.fullName}.`, 'success');
      setRepoInput('');
      setShowAddForm(false);
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add repository.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const loadMyGitHubRepos = useCallback(
    async (tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : githubAccessToken;
      if (!effectiveToken && !githubUserId) return;
      setGhLoading(true);
      setGhError(null);
      try {
        const res = await apiFetch('/api/security/github/my-repos', {
          method: 'POST',
          body: JSON.stringify({
            ...(effectiveToken ? { githubToken: effectiveToken } : {}),
            ...(githubUserId ? { githubUserId } : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load GitHub repositories.');
        setGhLogin(json.login || null);
        setGhIncludesPrivate(Boolean(json.includesPrivate));
        setGhRepos(json.repos ?? []);
      } catch (err) {
        setGhError(err instanceof Error ? err.message : 'Could not load GitHub repositories.');
      } finally {
        setGhLoading(false);
      }
    },
    [apiFetch, githubAccessToken, githubUserId]
  );

  useEffect(() => {
    if (activeOrg && (githubAccessToken || githubUserId)) {
      void loadMyGitHubRepos();
    }
  }, [activeOrg, githubAccessToken, githubUserId, loadMyGitHubRepos]);

  const handleAuthorizePrivateRepos = async () => {
    setGhLoading(true);
    setGhError(null);
    try {
      const token = await connectGithubRepos(false);
      if (!token) {
        throw new Error('GitHub did not return a session token. Please try again.');
      }
      await loadMyGitHubRepos(token);
      onToast('GitHub public repositories loaded (read-only identity scopes only).', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'GitHub authorization failed.';
      setGhError(msg);
      onToast(msg, 'error');
    } finally {
      setGhLoading(false);
    }
  };

  const handleScanGitHubRepo = async (ghRepo: GitHubRepoItem) => {
    setGhScanningFullName(ghRepo.fullName);
    try {
      const addRes = await apiFetch('/api/security/repositories/connect-public', {
        method: 'POST',
        body: JSON.stringify({
          fullName: ghRepo.fullName,
          defaultBranch: ghRepo.defaultBranch,
          visibility: ghRepo.visibility,
          environment: 'production',
          businessCriticality: 'high',
          internetExposed: ghRepo.visibility === 'public',
        }),
      });
      const addJson = await addRes.json();
      if (!addRes.ok) throw new Error(addJson.error || 'Could not connect repository.');

      const connectedRepo: RepoItem = addJson.repository;
      const scanRes = await apiFetch(`/api/security/repositories/${connectedRepo.id}/scan`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'real',
        }),
      });
      const scanJson = await scanRes.json();
      if (!scanRes.ok) throw new Error(scanJson.error || 'Live scan failed.');

      if (scanJson.scanJob?.status === 'failed') {
        onToast(scanJson.scanJob.errorMessage || 'Live scan failed.', 'error');
      } else {
        let statsNote = '';
        try {
          const parsed = scanJson.scanJob?.summaryJson ? JSON.parse(scanJson.scanJob.summaryJson) : null;
          if (parsed?.stats) {
            const total =
              (parsed.stats.advisoriesFound || 0) +
              (parsed.stats.secretsFound || 0) +
              (parsed.stats.misconfigsFound || 0);
            statsNote = ` — checked ${parsed.stats.packagesChecked} packages & ${parsed.stats.filesScanned} files (${total} match${total === 1 ? '' : 'es'})`;
          }
        } catch {
          // ignore
        }
        onToast(`Live scan complete for ${ghRepo.fullName}${statsNote}.`, 'success');
      }
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setGhScanningFullName(null);
    }
  };

  const handleScan = async (repo: RepoItem, mode: 'real' | 'demo') => {
    setBusyRepoId(repo.id);
    try {
      const res = await apiFetch(`/api/security/repositories/${repo.id}/scan`, {
        method: 'POST',
        body: JSON.stringify({
          mode,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Scan trigger failed.');
      if (json.scanJob?.status === 'failed') {
        onToast(json.scanJob.errorMessage || 'Scan failed.', 'error');
      } else if (mode === 'demo') {
        onToast(`Sample scan completed for ${repo.fullName}.`, 'success');
      } else {
        let statsNote = '';
        try {
          const parsed = json.scanJob?.summaryJson ? JSON.parse(json.scanJob.summaryJson) : null;
          if (parsed?.stats) {
            statsNote = ` (${parsed.stats.packagesChecked} packages, ${parsed.stats.filesScanned} files checked)`;
          }
        } catch {
          // ignore unparseable summary
        }
        onToast(`Live scan completed for ${repo.fullName}${statsNote}.`, 'success');
      }
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setBusyRepoId(null);
    }
  };

  const handleDisconnect = async (repo: RepoItem) => {
    setBusyRepoId(repo.id);
    try {
      const res = await apiFetch(`/api/security/repositories/${repo.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not disconnect repository.');
      onToast(`Disconnected ${repo.fullName}.`, 'info');
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Disconnect failed.', 'error');
    } finally {
      setBusyRepoId(null);
    }
  };

  const handleQuickAddAndScan = async (e: FormEvent) => {
    e.preventDefault();
    const raw = quickRepoInput.trim();
    if (!raw) return;
    setQuickScanning(true);
    try {
      const addRes = await apiFetch('/api/security/repositories/connect-public', {
        method: 'POST',
        body: JSON.stringify({
          fullName: raw,
          defaultBranch: 'main',
          environment: 'production',
          businessCriticality: 'high',
          internetExposed: true,
        }),
      });
      const addJson = await addRes.json();
      if (!addRes.ok) throw new Error(addJson.error || 'Failed to add repository.');

      const repo: RepoItem = addJson.repository;
      const scanRes = await apiFetch(`/api/security/repositories/${repo.id}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'real' }),
      });
      const scanJson = await scanRes.json();
      if (!scanRes.ok) throw new Error(scanJson.error || 'Live scan failed.');

      if (scanJson.scanJob?.status === 'failed') {
        onToast(scanJson.scanJob.errorMessage || 'Live scan failed.', 'error');
      } else {
        let statsNote = '';
        try {
          const parsed = scanJson.scanJob?.summaryJson ? JSON.parse(scanJson.scanJob.summaryJson) : null;
          if (parsed?.stats) {
            const total =
              (parsed.stats.advisoriesFound || 0) +
              (parsed.stats.secretsFound || 0) +
              (parsed.stats.misconfigsFound || 0);
            statsNote = ` — checked ${parsed.stats.packagesChecked} packages & ${parsed.stats.filesScanned} files (${total} match${total === 1 ? '' : 'es'})`;
          }
        } catch {
          // ignore
        }
        onToast(`Live scan complete for ${repo.fullName}${statsNote}.`, 'success');
      }

      setQuickRepoInput('');
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not run live scan.', 'error');
    } finally {
      setQuickScanning(false);
    }
  };

  const handleClearSampleData = async () => {
    setClearingSample(true);
    try {
      const res = await apiFetch('/api/security/sample-data', { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not clear sample data.');
      onToast('Sample repositories and placeholder findings cleared.', 'success');
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not clear sample data.', 'error');
    } finally {
      setClearingSample(false);
    }
  };

  const handleSeedDemo = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/security/integrations/demo/seed', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not seed demo repositories.');
      onToast('Sample repositories loaded.', 'info');
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load sample data.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Repositories
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Connect any public or private GitHub repo and run live OSV.dev vulnerability, secret, and configuration checks immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            <Plus className="h-4 w-4" />
            <span>Add Repository</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/security/integrations')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <span>Scanner Setup</span>
          </button>
        </div>
      </div>

      {/* Your Connected GitHub Account Repositories */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              {ghLogin ? `Your GitHub Repositories (@${ghLogin})` : 'Your GitHub Repositories'}
            </h2>
            <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
              {githubAccessToken && ghIncludesPrivate
                ? 'Showing your public and private GitHub repos (session token held only in browser memory, never saved).'
                : githubUserId
                  ? 'Showing public repos from your GitHub sign-in automatically. Load private repos anytime.'
                  : 'Connect your GitHub account to pick and scan your repos in one click.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(githubAccessToken || githubUserId) && (
              <button
                type="button"
                disabled={ghLoading}
                onClick={() => void loadMyGitHubRepos()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${ghLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            )}
            {!ghIncludesPrivate ? (
              <button
                type="button"
                disabled={ghLoading}
                onClick={() => void handleAuthorizePrivateRepos()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{githubUserId ? 'Refresh GitHub Identity' : 'Connect GitHub (Public)'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  clearGithubAccessToken();
                  setGhIncludesPrivate(false);
                  onToast('GitHub session token cleared from memory.', 'info');
                }}
                className="text-xs font-medium text-neutral-500 underline underline-offset-2 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
              >
                Clear session token
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                disabled={installingApp || !ghAppStatus?.oauthConfigured}
                onClick={() => void handleStartGitHubAppInstall()}
                title={
                  ghAppStatus?.oauthConfigured
                    ? 'Install the read-only GitHub App (Contents: read, Metadata: read)'
                    : 'GitHub App credentials are not configured on the server yet.'
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                {installingApp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Lock className="h-3.5 w-3.5" />}
                <span>
                  {ghAppStatus?.oauthConfigured
                    ? 'Install GitHub App (Read-Only)'
                    : 'GitHub App not configured'}
                </span>
              </button>
            )}
          </div>
        </div>
        {ghAppStatus && !ghAppStatus.oauthConfigured && (
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400">
            Private repositories require the read-only GitHub App (Contents: read, Metadata: read). Add the server environment variables (`GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`) to enable installation.
          </p>
        )}

        {ghError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {ghError}
          </p>
        )}

        {(githubAccessToken || githubUserId) && (
          <>
            {ghRepos.length > 6 && (
              <input
                type="text"
                value={ghFilter}
                onChange={(e) => setGhFilter(e.target.value)}
                placeholder="Filter your GitHub repositories..."
                className="w-full max-w-sm rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            )}

            {ghLoading && ghRepos.length === 0 ? (
              <div className="flex items-center gap-2 py-4 text-xs text-neutral-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading repositories from GitHub...</span>
              </div>
            ) : ghRepos.length === 0 ? (
              <p className="py-2 text-xs text-neutral-500">
                No public repositories found. Private repositories use the read-only GitHub App (Contents: read, Metadata: read) rather than broad OAuth write scopes.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-neutral-200 rounded-xl border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
                {ghRepos
                  .filter((r) => !ghFilter.trim() || r.fullName.toLowerCase().includes(ghFilter.trim().toLowerCase()))
                  .map((ghRepo) => {
                    const scanningThis = ghScanningFullName === ghRepo.fullName;
                    return (
                      <div
                        key={ghRepo.fullName}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-neutral-950 dark:text-white">
                              {ghRepo.fullName}
                            </span>
                            <span className="rounded border border-neutral-300 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral-600 dark:border-neutral-700 dark:text-neutral-300">
                              {ghRepo.visibility}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                            {ghRepo.defaultBranch}
                            {ghRepo.language ? ` · ${ghRepo.language}` : ''}
                            {ghRepo.description ? ` · ${ghRepo.description}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(ghScanningFullName)}
                          onClick={() => void handleScanGitHubRepo(ghRepo)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-[11px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                        >
                          {scanningThis ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                          <span>{scanningThis ? 'Scanning...' : 'Scan Live'}</span>
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </>
        )}
      </div>

      {/* One-Click Real Live Scan Bar */}
      <form
        onSubmit={handleQuickAddAndScan}
        className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center dark:border-neutral-800 dark:bg-[#0F172A]"
      >
        <input
          type="text"
          value={quickRepoInput}
          onChange={(e) => setQuickRepoInput(e.target.value)}
          disabled={quickScanning}
          placeholder="Or paste any public GitHub repo (e.g. expressjs/express)"
          className="flex-1 rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus:border-white"
        />
        <button
          type="submit"
          disabled={quickScanning || !quickRepoInput.trim()}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 whitespace-nowrap"
        >
          {quickScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          <span>{quickScanning ? 'Scanning Live...' : 'Add & Scan Live'}</span>
        </button>
      </form>

      {repos.some((r) => r.isDemo) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-300 bg-[#F7F7F5] px-4 py-3 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">
          <p>
            <strong>Placeholder sample repos detected:</strong> Repos tagged{' '}
            <span className="font-mono font-semibold">Sample data</span> are fictional examples (they don&apos;t exist on GitHub). Clear them or add a real GitHub repo above to run live scans.
          </p>
          {(activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead') && (
            <button
              type="button"
              disabled={clearingSample}
              onClick={() => void handleClearSampleData()}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white whitespace-nowrap"
            >
              {clearingSample ? 'Clearing...' : 'Clear Sample Repos'}
            </button>
          )}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleConnectPublic}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Add GitHub Repository for Live Scanning
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Public repos scan live with zero setup. For private repos, add the repo here and supply a one-time read-only GitHub token on its detail page (or configure the GitHub App).
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                GitHub owner/repository or URL
              </label>
              <input
                type="text"
                required
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="e.g. expressjs/express or vercel/next.js"
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Default branch
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Environment
              </label>
              <select
                value={env}
                onChange={(e) => setEnv(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="internal">Internal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Business Criticality
              </label>
              <select
                value={criticality}
                onChange={(e) => setCriticality(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={internetExposed}
                  onChange={(e) => setInternetExposed(e.target.checked)}
                />
                <span>Internet-exposed service</span>
              </label>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
            >
              {submitting ? 'Connecting...' : 'Save Repository'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />
          ))}
        </div>
      ) : repos.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <FolderGit2 className="mx-auto h-10 w-10 text-neutral-400" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
              No repositories connected yet
            </h2>
            <p className="mx-auto max-w-md text-sm text-neutral-600 dark:text-neutral-400">
              Add any GitHub repository to run a live dependency, secret, and configuration scan immediately — no CLI setup required.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="rounded-xl bg-neutral-950 px-4 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              Add Real GitHub Repo
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSeedDemo()}
              className="text-xs font-medium text-neutral-500 underline underline-offset-2 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200"
            >
              Or load optional sample data
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {repos.map((repo) => {
            const busy = busyRepoId === repo.id;
            return (
              <div
                key={repo.id}
                className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/security/repositories/${repo.id}`)}
                      className="text-left min-w-0"
                    >
                      <p className="truncate text-base font-bold text-neutral-950 hover:underline dark:text-white">
                        {repo.fullName}
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        {repo.defaultBranch} · {repo.environment} · {repo.businessCriticality} criticality
                      </p>
                    </button>
                    <DemoDataMarker isDemo={repo.isDemo} />
                  </div>

                  <div className="grid grid-cols-4 gap-2 rounded-xl border border-neutral-200 bg-neutral-50 p-2.5 text-center dark:border-neutral-800 dark:bg-neutral-900">
                    <div>
                      <p className="font-mono text-sm font-bold text-red-600 dark:text-red-400 tabular-nums">
                        {repo.openCounts.critical}
                      </p>
                      <p className="text-[10px] text-neutral-500">Crit</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                        {repo.openCounts.high}
                      </p>
                      <p className="text-[10px] text-neutral-500">High</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {repo.openCounts.medium}
                      </p>
                      <p className="text-[10px] text-neutral-500">Med</p>
                    </div>
                    <div>
                      <p className="font-mono text-sm font-bold text-neutral-700 dark:text-neutral-300 tabular-nums">
                        {repo.openCounts.low}
                      </p>
                      <p className="text-[10px] text-neutral-500">Low</p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/security/repositories/${repo.id}`)}
                    className="text-xs font-semibold text-neutral-900 hover:underline dark:text-white"
                  >
                    {repo.isDemo ? 'Details & Sample Data' : 'Details & Live Scan'}
                  </button>
                  <div className="flex items-center gap-1.5">
                    {repo.isDemo ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/security/repositories/${repo.id}`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
                      >
                        <span>View Sample</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleScan(repo, 'real')}
                        className="inline-flex items-center gap-1 rounded-lg bg-neutral-950 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
                      >
                        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                        <span>Live Scan</span>
                      </button>
                    )}
                    {activeOrg?.role === 'admin' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDisconnect(repo)}
                        title="Disconnect repository"
                        aria-label={`Disconnect ${repo.fullName}`}
                        className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:text-red-600 dark:border-neutral-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
