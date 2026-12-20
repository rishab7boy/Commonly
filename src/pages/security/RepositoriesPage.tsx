import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  FolderGit2,
  Loader2,
  Play,
  Plus,
  Sparkles,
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

export function RepositoriesPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [repos, setRepos] = useState<RepoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [branch, setBranch] = useState('main');
  const [env, setEnv] = useState('production');
  const [criticality, setCriticality] = useState('high');
  const [internetExposed, setInternetExposed] = useState(true);
  const [busyRepoId, setBusyRepoId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    if (activeOrg) void loadRepos();
  }, [activeOrg, loadRepos]);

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

  const handleScan = async (repo: RepoItem, mode: 'real' | 'demo') => {
    setBusyRepoId(repo.id);
    try {
      const res = await apiFetch(`/api/security/repositories/${repo.id}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Scan trigger failed.');
      if (json.scanJob?.status === 'failed') {
        onToast(json.scanJob.errorMessage || 'Scan failed.', 'error');
      } else {
        onToast(
          mode === 'demo'
            ? `Demonstration scan completed for ${repo.fullName}.`
            : `Security scan completed for ${repo.fullName}.`,
          'success'
        );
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

  const handleSeedDemo = async () => {
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/security/integrations/demo/seed', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not seed demo repositories.');
      onToast('Demonstration repositories ready.', 'success');
      await loadRepos();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to seed demo.', 'error');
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
            Manage connected codebases, configure environment exposure, and run Trivy / OSV-Scanner assessments.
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
            <span>GitHub App Setup</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleConnectPublic}
          className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Connect Public GitHub Repository (or Import Target)
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Private repositories should be connected via the official GitHub App on the Integrations page.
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
                placeholder="e.g. acme-org/payments-service"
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
              Add a repository above, connect a GitHub App installation, or load sample Demonstration Mode repositories to inspect normalized Trivy and OSV-Scanner workflows.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="rounded-xl bg-neutral-950 px-4 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              Add Repository
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Enable Demonstration Repositories</span>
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
                    Details & Scanner JSON
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleScan(repo, repo.isDemo ? 'demo' : 'real')}
                      className="inline-flex items-center gap-1 rounded-lg bg-neutral-950 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
                    >
                      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                      <span>{repo.isDemo ? 'Demo Scan' : 'Scan'}</span>
                    </button>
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
