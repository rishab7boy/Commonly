import { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { DemoDataMarker, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface ScanRow {
  id: number;
  repositoryId: number;
  repoFullName: string;
  scanner: string;
  status: string;
  trigger: string;
  isDemo: boolean;
  durationMs: number | null;
  summaryJson: string;
  errorMessage: string | null;
  createdAt: string;
}

export function ScanHistoryPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/security/scans');
      const json = await res.json();
      if (res.ok) setScans(json.scans ?? []);
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Scan History
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Execution history across Trivy and OSV-Scanner jobs, including trigger source, duration, and status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Scan ID</th>
                <th className="px-4 py-3 font-semibold">Repository</th>
                <th className="px-4 py-3 font-semibold">Scanner</th>
                <th className="px-4 py-3 font-semibold">Trigger</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Duration</th>
                <th className="px-4 py-3 font-semibold">Summary</th>
                <th className="px-4 py-3 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-neutral-500">
                    Loading scan jobs...
                  </td>
                </tr>
              ) : scans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-neutral-500">
                    <Activity className="mx-auto h-8 w-8 text-neutral-400 mb-2" />
                    No repository scans have been executed yet.
                  </td>
                </tr>
              ) : (
                scans.map((s) => {
                  let summaryObj: {
                    mode?: string;
                    totalFindings?: number;
                    critical?: number;
                    high?: number;
                    medium?: number;
                    low?: number;
                    stats?: {
                      packagesChecked?: number;
                      filesScanned?: number;
                    };
                  } = {};
                  try {
                    summaryObj = JSON.parse(s.summaryJson || '{}');
                  } catch {
                    summaryObj = {};
                  }
                  const scannerLabel =
                    summaryObj.mode === 'live' ? 'Live (GitHub + OSV.dev)' : s.scanner;
                  const statsPart = summaryObj.stats
                    ? `${summaryObj.stats.packagesChecked ?? 0} pkgs · ${summaryObj.stats.filesScanned ?? 0} files · `
                    : '';
                  const summaryLabel = s.errorMessage
                    ? s.errorMessage
                    : `${statsPart}Total ${summaryObj.totalFindings ?? 0} (C:${summaryObj.critical ?? 0}, H:${summaryObj.high ?? 0}, M:${summaryObj.medium ?? 0}, L:${summaryObj.low ?? 0})`;

                  return (
                    <tr key={s.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/40">
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        #{s.id} <DemoDataMarker isDemo={s.isDemo} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/security/repositories/${s.repositoryId}`)}
                          className="font-semibold hover:underline"
                        >
                          {s.repoFullName}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono">{scannerLabel}</td>
                      <td className="px-4 py-3 capitalize">{s.trigger}</td>
                      <td className="px-4 py-3"><StatusTag status={s.status} /></td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        {s.durationMs ? `${s.durationMs}ms` : '—'}
                      </td>
                      <td className="px-4 py-3 max-w-sm truncate text-neutral-600 dark:text-neutral-300">
                        {summaryLabel}
                      </td>
                      <td className="px-4 py-3 font-mono text-neutral-500 whitespace-nowrap">
                        {new Date(s.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
