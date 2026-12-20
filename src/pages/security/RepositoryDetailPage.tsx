import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { ArrowLeft, Loader2, Play, Sparkles, Upload } from 'lucide-react';
import { DemoDataMarker, SeverityTag, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface RepoDetailResponse {
  repository: {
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
  };
  findings: Array<{
    id: number;
    findingCode: string;
    title: string;
    severity: string;
    status: string;
    priorityScore: number;
    priorityBucket: string;
    sourceScanner: string;
    isDemo: boolean;
  }>;
  scans: Array<{
    id: number;
    scanner: string;
    status: string;
    trigger: string;
    isDemo: boolean;
    durationMs: number | null;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

export function RepositoryDetailPage({
  repoId,
  onNavigate,
  onToast,
}: {
  repoId: string;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch } = useSecurityAuth();
  const [detail, setDetail] = useState<RepoDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [env, setEnv] = useState('production');
  const [criticality, setCriticality] = useState('high');
  const [exposed, setExposed] = useState(true);
  const [trivyInput, setTrivyInput] = useState('');
  const [osvInput, setOsvInput] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/security/repositories/${repoId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Repository not found.');
      setDetail(json);
      setEnv(json.repository.environment);
      setCriticality(json.repository.businessCriticality);
      setExposed(json.repository.internetExposed);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load repository.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onToast, repoId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveRiskMetadata = async () => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/repositories/${repoId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          environment: env,
          businessCriticality: criticality,
          internetExposed: exposed,
        }),
      });
      if (!res.ok) throw new Error('Failed to update repository settings.');
      onToast('Repository risk context updated & finding priorities recalculated.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleScanMode = async (mode: 'real' | 'demo') => {
    setBusy(true);
    try {
      let trivyJson: unknown;
      let osvJson: unknown;
      if (mode === 'real' && trivyInput.trim()) {
        trivyJson = JSON.parse(trivyInput);
      }
      if (mode === 'real' && osvInput.trim()) {
        osvJson = JSON.parse(osvInput);
      }

      const res = await apiFetch(`/api/security/repositories/${repoId}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode, trivyJson, osvJson }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Scan failed.');
      if (json.scanJob?.status === 'failed') {
        onToast(json.scanJob.errorMessage || 'Scan failed.', 'error');
      } else {
        onToast('Scan completed cleanly.', 'success');
        setTrivyInput('');
        setOsvInput('');
      }
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid JSON or scan error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFileLoad = (setter: (v: string) => void) => async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setter(text);
    onToast(`Loaded ${file.name} locally — click Ingest Real Scan JSON to normalize.`, 'info');
  };

  if (loading || !detail) {
    return <div className="h-64 rounded-2xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />;
  }

  const repo = detail.repository;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/security/repositories')}
        className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to repositories</span>
      </button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
              {repo.fullName}
            </h1>
            <DemoDataMarker isDemo={repo.isDemo} />
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Branch: {repo.defaultBranch} · Visibility: {repo.visibility} · Last scanned:{' '}
            {repo.lastScanAt ? new Date(repo.lastScanAt).toLocaleString() : 'Never'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleScanMode('real')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            <span>Run Real Trivy + OSV Scan</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleScanMode('demo')}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Run Demonstration Scan</span>
          </button>
        </div>
      </div>

      {/* Business Context + Scanner JSON Ingestion */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Risk Prioritisation Context
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Adjusting environment, exposure, or business criticality automatically recalculates priority scores for every finding in this repository.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Environment
              </label>
              <select
                value={env}
                onChange={(e) => setEnv(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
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
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={exposed}
              onChange={(e) => setExposed(e.target.checked)}
            />
            <span>Internet-exposed API / web application</span>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveRiskMetadata()}
            className="rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
          >
            Save Context & Recalculate
          </button>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Ingest Real Trivy / OSV-Scanner JSON Output
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Run <code className="font-mono">trivy fs --format json .</code> or{' '}
            <code className="font-mono">osv-scanner --format json -r .</code> in CI and upload the JSON reports here to normalize findings directly into Commonly Security (marked as verified Real data).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 p-3 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900">
              <Upload className="h-4 w-4" />
              <span>{trivyInput ? 'Trivy JSON loaded' : 'Load Trivy JSON'}</span>
              <input type="file" accept=".json,application/json" className="hidden" onChange={handleFileLoad(setTrivyInput)} />
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 p-3 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-900">
              <Upload className="h-4 w-4" />
              <span>{osvInput ? 'OSV JSON loaded' : 'Load OSV-Scanner JSON'}</span>
              <input type="file" accept=".json,application/json" className="hidden" onChange={handleFileLoad(setOsvInput)} />
            </label>
          </div>
          {(trivyInput || osvInput) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleScanMode('real')}
              className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Ingest Real Scanner Reports Now
            </button>
          )}
        </div>
      </div>

      {/* Findings Table for Repo */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Repository Findings ({detail.findings.length})
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
              <tr>
                <th className="pb-2.5 pr-4 font-semibold">ID</th>
                <th className="pb-2.5 pr-4 font-semibold">Severity</th>
                <th className="pb-2.5 pr-4 font-semibold">Title</th>
                <th className="pb-2.5 pr-4 font-semibold">Scanner</th>
                <th className="pb-2.5 pr-4 font-semibold">Priority</th>
                <th className="pb-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {detail.findings.map((f) => (
                <tr
                  key={f.id}
                  onClick={() => onNavigate(`/security/findings/${f.id}`)}
                  className="cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                >
                  <td className="py-3 pr-4 font-mono">{f.findingCode}</td>
                  <td className="py-3 pr-4"><SeverityTag severity={f.severity} /></td>
                  <td className="py-3 pr-4 font-medium text-neutral-950 dark:text-white">
                    {f.title} <DemoDataMarker isDemo={f.isDemo} />
                  </td>
                  <td className="py-3 pr-4 font-mono text-neutral-500">{f.sourceScanner}</td>
                  <td className="py-3 pr-4 font-mono">{f.priorityScore} · {f.priorityBucket}</td>
                  <td className="py-3"><StatusTag status={f.status} /></td>
                </tr>
              ))}
              {detail.findings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-neutral-500">
                    No findings recorded for this repository yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Repo Scan History */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Repository Scan History
        </h2>
        <div className="mt-4 space-y-2">
          {detail.scans.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200 px-4 py-3 text-xs dark:border-neutral-800"
            >
              <div>
                <p className="font-semibold text-neutral-900 dark:text-white">
                  {s.scanner} · {s.trigger} trigger <DemoDataMarker isDemo={s.isDemo} />
                </p>
                {s.errorMessage && (
                  <p className="mt-0.5 text-red-600 dark:text-red-400">{s.errorMessage}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-neutral-500">
                  {new Date(s.createdAt).toLocaleString()} · {s.durationMs ? `${s.durationMs}ms` : '—'}
                </span>
                <StatusTag status={s.status} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
