import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarClock } from 'lucide-react';
import { DemoDataMarker, SeverityTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface DigestPayload {
  generatedAt: string;
  periodLabel: string;
  headline: string;
  netChange: number;
  metrics: {
    newThisWeek: number;
    closedThisWeek: number;
    openTotal: number;
    overdueCount: number;
    unassignedCount: number;
    meanTimeToFixDays: number | null;
    duplicatesMerged: number;
    controlsWithEvidence: number;
    totalControls: number;
    pendingRecurringTasks: number;
  };
  topThreeFixes: Array<{
    id: number;
    findingCode: string;
    title: string;
    severity: string;
    priorityScore: number;
    repoFullName: string;
    isDemo: boolean;
  }>;
  topTeams: Array<{ team: string; openCount: number; criticalHigh: number; overdue: number }>;
  includesDemoData: boolean;
}

export function DigestPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [digest, setDigest] = useState<DigestPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/security/digest');
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not load weekly digest.');
      setDigest(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load digest.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  if (loading) return <div className="h-64 rounded-xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />;
  if (error || !digest) {
    return (
      <div className="rounded-xl border border-red-300 bg-red-50 p-6 text-xs text-red-900">
        {error || 'Digest unavailable.'}
      </div>
    );
  }

  const m = digest.metrics;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-500">
            <CalendarClock className="h-4 w-4" />
            <span>60-Second Manager Digest · {digest.periodLabel}</span>
            <DemoDataMarker isDemo={digest.includesDemoData} />
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            {digest.headline}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Are we getting safer? Net open risk change this week:{' '}
            <strong className="font-mono">
              {digest.netChange > 0 ? `+${digest.netChange}` : digest.netChange}
            </strong>{' '}
            ({m.newThisWeek} new, {m.closedThisWeek} closed).
          </p>
        </div>
      </div>

      {/* 4 Key Numbers */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111111]">
          <p className="text-xs font-semibold text-neutral-500">Open Risks</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">{m.openTotal}</p>
          <p className="mt-1 text-[11px] text-neutral-500">{m.unassignedCount} unassigned</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111111]">
          <p className="text-xs font-semibold text-neutral-500">Overdue SLA</p>
          <p className={`mt-2 font-mono text-3xl font-bold tabular-nums ${m.overdueCount > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>
            {m.overdueCount}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">{m.duplicatesMerged} duplicate alerts merged</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111111]">
          <p className="text-xs font-semibold text-neutral-500">Mean Time To Fix</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {m.meanTimeToFixDays !== null ? `${m.meanTimeToFixDays}d` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">From real fixed timestamps</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#111111]">
          <p className="text-xs font-semibold text-neutral-500">Audit Prep Controls</p>
          <p className="mt-2 font-mono text-3xl font-bold tabular-nums">
            {m.controlsWithEvidence}/{m.totalControls}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">{m.pendingRecurringTasks} recurring tasks open</p>
        </div>
      </div>

      {/* Top 3 Fixes */}
      <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#111111]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">Top 3 Things To Fix Next</h2>
          <button
            type="button"
            onClick={() => onNavigate('/security/findings')}
            className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2"
          >
            Open Risk Inbox <ArrowRight className="h-3 w-3" />
          </button>
        </div>
        {digest.topThreeFixes.length === 0 ? (
          <p className="text-xs text-neutral-500">Nothing urgent queued right now.</p>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {digest.topThreeFixes.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onNavigate(`/security/findings/${f.id}`)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#F7F7F5] px-2 rounded-lg dark:hover:bg-neutral-900"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <SeverityTag severity={f.severity} />
                    <span className="font-mono text-xs text-neutral-500">{f.findingCode}</span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold">{f.title}</p>
                </div>
                <span className="font-mono text-sm font-bold">{f.priorityScore}/100</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top Teams */}
      {digest.topTeams.length > 0 && (
        <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#111111]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">Teams With Most Open Risk</h2>
          <div className="divide-y divide-neutral-200 text-xs dark:divide-neutral-800">
            {digest.topTeams.map((t) => (
              <div key={t.team} className="flex items-center justify-between py-2.5">
                <span className="font-semibold">{t.team}</span>
                <span className="font-mono text-neutral-600 dark:text-neutral-400">
                  {t.openCount} open · {t.criticalHigh} crit/high · {t.overdue} overdue
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
