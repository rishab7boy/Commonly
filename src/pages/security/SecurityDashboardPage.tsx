import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  FolderGit2,
  Info,
  KeyRound,
  Package,
  RefreshCw,
  ServerCog,
  ShieldAlert,
} from 'lucide-react';
import { DemoDataMarker, SeverityTag, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface DashboardOverviewData {
  scope: 'all' | 'real' | 'demo';
  counts: {
    connectedRepos: number;
    totalFindings: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    exposedSecrets: number;
    vulnerableDependencies: number;
    misconfigurations: number;
    resolvedCount: number;
    unresolvedCount: number;
    unassignedCount: number;
    acceptedRiskCount: number;
    overdueCount: number;
    mergedDuplicatesSaved: number;
    meanTimeToFixDays: number | null;
    realFindingsCount: number;
    demoFindingsCount: number;
  };
  slaPolicy?: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  burndown: Array<{
    label: string;
    date: string;
    openCount: number;
  }>;
  topTeamsByOpenRisk: Array<{
    team: string;
    openCount: number;
    criticalHigh: number;
    overdue: number;
  }>;
  health: {
    score: number | null;
    statusLabel: string;
    formulaDescription: string;
    weights: Record<string, number>;
    activeCounts: Record<string, number>;
    weightedDeduction: number;
    repositoryCount: number;
  };
  recentScans: Array<{
    id: number;
    repositoryId: number;
    repoName: string;
    scanner: string;
    status: string;
    trigger: string;
    isDemo: boolean;
    durationMs: number | null;
    createdAt: string;
  }>;
  riskTrends: Array<{
    label: string;
    date: string;
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
    isDemo: boolean;
  }>;
  topPriorityFindings: Array<{
    id: number;
    findingCode: string;
    title: string;
    severity: string;
    priorityScore: number;
    priorityBucket: string;
    priorityAction: string;
    repoFullName: string;
    status: string;
    isDemo: boolean;
    assigneeUserId?: number | null;
    dueDate?: string | null;
    remediation?: string;
    description?: string;
  }>;
  nextFinding?: {
    id: number;
    findingCode: string;
    title: string;
    severity: string;
    priorityScore: number;
    priorityBucket: string;
    priorityAction: string;
    repoFullName: string;
    status: string;
    isDemo: boolean;
    assigneeUserId?: number | null;
    dueDate?: string | null;
    remediation?: string;
    description?: string;
  } | null;
  recentActivity: Array<{
    id: number;
    actorEmail: string;
    action: string;
    resourceType: string;
    createdAt: string;
  }>;
  unreadNotifications: Array<{
    id: number;
    title: string;
    body: string;
    severity: string;
  }>;
}

export function SecurityDashboardPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [scope, setScope] = useState<'all' | 'real' | 'demo'>('all');
  const [data, setData] = useState<DashboardOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [members, setMembers] = useState<Array<{ userId: number | null; invitedEmail: string; displayName: string | null }>>([]);
  const [actionMode, setActionMode] = useState<'none' | 'handoff' | 'accept'>('none');
  const [handoffUserId, setHandoffUserId] = useState('');
  const [acceptReason, setAcceptReason] = useState('');
  const [acceptExpires, setAcceptExpires] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const isLeadOrAdmin = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, teamRes] = await Promise.all([
        apiFetch(`/api/security/dashboard?scope=${scope}`),
        apiFetch('/api/security/team'),
      ]);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load security overview.');
      setData(json);
      if (teamRes.ok) {
        const teamJson = await teamRes.json();
        setMembers(Array.isArray(teamJson.members) ? teamJson.members : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, scope]);

  useEffect(() => {
    if (activeOrg) void loadDashboard();
  }, [activeOrg, loadDashboard]);

  const markNotificationsRead = async () => {
    await apiFetch('/api/security/notifications/read-all', { method: 'POST' });
    void loadDashboard();
  };

  const handleHandoff = async (findingId: number) => {
    if (!handoffUserId) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assigneeUserId: Number(handoffUserId) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not hand off finding.');
      setActionMode('none');
      setHandoffUserId('');
      setActionMessage('Owner updated.');
      await loadDashboard();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Hand off failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleAcceptRisk = async (findingId: number) => {
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/accept-risk`, {
        method: 'POST',
        body: JSON.stringify({ reason: acceptReason, expiresAt: acceptExpires }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not accept risk.');
      setActionMode('none');
      setAcceptReason('');
      setAcceptExpires('');
      setActionMessage('Risk accepted with expiry date.');
      await loadDashboard();
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Risk acceptance failed.');
    } finally {
      setActionBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded-lg bg-neutral-200 animate-pulse dark:bg-neutral-800" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const c = data.counts;
  const maxTrend = Math.max(1, ...data.riskTrends.map((t) => t.total));
  const sevTotal = Math.max(1, c.critical + c.high + c.medium + c.low);

  return (
    <div className="space-y-6">
      {/* Header & Scope Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Security Dashboard
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Finding risks is easy. Fixing them is the hard part. · Live findings:{' '}
            <strong className="tabular-nums">{c.realFindingsCount}</strong> · Sample data:{' '}
            <strong className="tabular-nums">{c.demoFindingsCount}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-neutral-900">
            {(['all', 'real', 'demo'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  scope === s
                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {s === 'all' ? 'All Data' : s === 'real' ? 'Live Scans Only' : 'Sample Data'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/security/digest')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
          >
            <span>Weekly Digest</span>
          </button>

          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Single Next Finding Card */}
      {(() => {
        const next = data.nextFinding ?? data.topPriorityFindings[0] ?? null;
        if (!next) {
          return (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#111111]">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                    No open issues found
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Connect a repository or run a scan to check for security findings.
                  </p>
                </div>
              </div>
            </div>
          );
        }
        return (
          <section className="rounded-2xl border border-neutral-950/15 bg-white p-6 space-y-4 dark:border-neutral-700 dark:bg-[#111111]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Next finding to handle
                  </span>
                  <SeverityTag severity={next.severity} />
                  <StatusTag status={next.status} />
                  <DemoDataMarker isDemo={next.isDemo} />
                </div>
                <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                  {next.title}
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {next.repoFullName} · {next.priorityAction || next.priorityBucket}
                  {next.dueDate ? ` · Due ${next.dueDate}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(`/security/findings/${next.id}` as AppRoute)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                >
                  <span>Fix</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                {isLeadOrAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActionMode((m) => (m === 'handoff' ? 'none' : 'handoff'))}
                      className="inline-flex min-h-[38px] items-center rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    >
                      Hand off
                    </button>
                    <button
                      type="button"
                      onClick={() => setActionMode((m) => (m === 'accept' ? 'none' : 'accept'))}
                      className="inline-flex min-h-[38px] items-center rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                    >
                      Accept risk
                    </button>
                  </>
                )}
              </div>
            </div>

            {actionMode === 'handoff' && isLeadOrAdmin && (
              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                <select
                  value={handoffUserId}
                  onChange={(e) => setHandoffUserId(e.target.value)}
                  className="min-w-[220px] rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                >
                  <option value="">Choose workspace member...</option>
                  {members
                    .filter((m) => m.userId !== null)
                    .map((m) => (
                      <option key={m.userId} value={String(m.userId)}>
                        {m.displayName || m.invitedEmail} ({m.invitedEmail})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!handoffUserId || actionBusy}
                  onClick={() => void handleHandoff(next.id)}
                  className="rounded-xl bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                >
                  Confirm hand off
                </button>
              </div>
            )}

            {actionMode === 'accept' && isLeadOrAdmin && (
              <div className="grid gap-2 border-t border-neutral-200 pt-3 sm:grid-cols-12 dark:border-neutral-800">
                <input
                  type="text"
                  value={acceptReason}
                  onChange={(e) => setAcceptReason(e.target.value)}
                  placeholder="Business reason (at least 10 characters)"
                  className="sm:col-span-6 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <input
                  type="date"
                  value={acceptExpires}
                  onChange={(e) => setAcceptExpires(e.target.value)}
                  className="sm:col-span-3 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  disabled={acceptReason.trim().length < 10 || !acceptExpires || actionBusy}
                  onClick={() => void handleAcceptRisk(next.id)}
                  className="sm:col-span-3 rounded-xl bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                >
                  Confirm accept risk
                </button>
              </div>
            )}

            {actionMessage && (
              <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">{actionMessage}</p>
            )}
          </section>
        );
      })()}

      {/* Explicit honesty disclosure if sample data is included */}
      {c.demoFindingsCount > 0 && scope !== 'real' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-300 bg-[#F7F7F5] px-4 py-3 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <strong>Sample data included:</strong> Findings labelled{' '}
              <span className="font-mono font-semibold">Sample data</span> are example scanner outputs for testing workflows. You can filter to <strong>Live Scans Only</strong> or clear sample data anytime in <strong>Audit &amp; Data</strong>.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/security/repositories')}
              className="font-semibold underline underline-offset-2 whitespace-nowrap"
            >
              Scan a real repo
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/security/audit')}
              className="font-semibold underline underline-offset-2 whitespace-nowrap"
            >
              Clear sample data
            </button>
          </div>
        </div>
      )}

      {/* Alerts banner if unread notifications */}
      {data.unreadNotifications.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5 text-xs text-neutral-800 dark:text-neutral-200">
            <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>
              <strong>{data.unreadNotifications.length} new alert(s):</strong> {data.unreadNotifications[0].title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void markNotificationsRead()}
            className="text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            Dismiss alerts
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('/security/repositories')}
          className="rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0F172A] dark:hover:border-neutral-600"
        >
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold">Connected Repositories</span>
            <FolderGit2 className="h-4 w-4" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.connectedRepos}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Active monitored codebases
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('/security/findings')}
          className="rounded-2xl border border-neutral-200 bg-white p-5 text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0F172A] dark:hover:border-neutral-600"
        >
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold">Total Security Findings</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.totalFindings}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {c.unresolvedCount} unresolved · {c.resolvedCount} resolved
          </p>
        </button>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold">Critical & High Open</span>
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {c.critical + c.high}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {c.critical} Critical · {c.high} High · {c.overdueCount} overdue
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400">
            <span className="text-xs font-semibold">Medium & Low Open</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.medium + c.low}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {c.medium} Medium · {c.low} Low · {c.acceptedRiskCount} accepted risk
          </p>
        </div>
      </div>

      {/* Phase 5 Executive Readiness Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Mean Time to Fix
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.meanTimeToFixDays !== null ? `${c.meanTimeToFixDays} days` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            {c.resolvedCount > 0 ? `Across ${c.resolvedCount} closed risks` : 'Close a risk to start tracking'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/security/findings')}
          className="rounded-2xl border border-neutral-200 bg-white p-4 text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Overdue SLA
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.overdueCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            Critical SLA: {data.slaPolicy?.critical ?? 7}d
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/security/findings')}
          className="rounded-2xl border border-neutral-200 bg-white p-4 text-left transition-colors hover:border-neutral-400 dark:border-neutral-800 dark:bg-[#0F172A]"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Unassigned Risks
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.unassignedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            Assign an owner so alerts do not stall
          </p>
        </button>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0F172A]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Duplicate Alerts Merged
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-neutral-950 dark:text-white">
            {c.mergedDuplicatesSaved}
          </p>
          <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            Noise cut via asset + cause grouping
          </p>
        </div>
      </div>

      {/* Burn-down over time & Top Teams by Open Risk */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Open Risk Burn-down (6 weeks)
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Computed from real detected and closed timestamps
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/security/compliance')}
              className="text-xs font-semibold text-neutral-900 underline underline-offset-2 dark:text-neutral-200"
            >
              Compliance Prep
            </button>
          </div>
          {(() => {
            const series = data.burndown ?? [];
            const maxOpen = Math.max(1, ...series.map((b) => b.openCount));
            if (series.length === 0) {
              return (
                <p className="mt-6 text-xs text-neutral-500">
                  No risk history yet.
                </p>
              );
            }
            return (
              <div className="mt-5 grid grid-cols-6 items-end gap-3 h-36">
                {series.map((b) => {
                  const pct = b.openCount === 0 ? 6 : Math.max(12, Math.round((b.openCount / maxOpen) * 100));
                  return (
                    <div
                      key={b.date}
                      className="flex h-full flex-col items-center justify-end gap-1.5"
                    >
                      <span className="font-mono text-xs font-semibold tabular-nums text-neutral-900 dark:text-neutral-100">
                        {b.openCount}
                      </span>
                      <div
                        className="w-full max-w-[44px] rounded-t-md bg-neutral-950 dark:bg-neutral-100 transition-all"
                        style={{ height: `${pct}%` }}
                        title={`${b.date}: ${b.openCount} open risks`}
                      />
                      <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        {b.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Top Teams by Open Risk
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Ranked by Critical/High exposure first
          </p>
          {(data.topTeamsByOpenRisk ?? []).length === 0 ? (
            <p className="mt-6 text-xs text-neutral-500 dark:text-neutral-400">
              No open risks assigned to teams yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                  <tr>
                    <th className="pb-2 pr-3 font-semibold">Team</th>
                    <th className="pb-2 pr-3 text-right font-semibold">Open</th>
                    <th className="pb-2 pr-3 text-right font-semibold">Crit/High</th>
                    <th className="pb-2 text-right font-semibold">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {data.topTeamsByOpenRisk.map((t) => (
                    <tr key={t.team}>
                      <td className="py-2.5 pr-3 font-semibold text-neutral-950 dark:text-white">
                        {t.team}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {t.openCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold">
                        {t.criticalHigh}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {t.overdue > 0 ? (
                          <span className="font-bold text-red-700 dark:text-red-400">{t.overdue}</span>
                        ) : (
                          '0'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Category Breakdown + Transparent Health Score */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Transparent Health Overview */}
        <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Documented Security Health Overview
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                {data.health.statusLabel}
              </p>
            </div>
            <p className="font-mono text-3xl font-bold tabular-nums text-neutral-950 dark:text-white">
              {data.health.score !== null ? `${data.health.score}/100` : 'N/A'}
            </p>
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div
              className={`h-full transition-all ${
                (data.health.score ?? 100) >= 85
                  ? 'bg-emerald-600'
                  : (data.health.score ?? 100) >= 60
                    ? 'bg-amber-500'
                    : 'bg-red-600'
              }`}
              style={{ width: `${data.health.score ?? 0}%` }}
            />
          </div>

          <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs space-y-1.5 dark:border-neutral-800 dark:bg-neutral-900">
            <p className="font-semibold text-neutral-800 dark:text-neutral-200">
              Transparent Calculation Formula:
            </p>
            <p className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400 break-words">
              {data.health.formulaDescription}
            </p>
            <p className="text-neutral-600 dark:text-neutral-400">
              Active deductions: {data.health.weightedDeduction} pts across {data.health.repositoryCount} repos (Critical: {data.health.activeCounts.critical}×15, High: {data.health.activeCounts.high}×8, Medium: {data.health.activeCounts.medium}×3, Low: {data.health.activeCounts.low}×1).
            </p>
          </div>

          {/* Exposed Secrets / Deps / Misconfigs */}
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
              <KeyRound className="mx-auto h-4 w-4 text-red-600 dark:text-red-400" />
              <p className="mt-1 text-lg font-bold tabular-nums">{c.exposedSecrets}</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Exposed Secrets</p>
            </div>
            <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
              <Package className="mx-auto h-4 w-4 text-blue-600 dark:text-blue-400" />
              <p className="mt-1 text-lg font-bold tabular-nums">{c.vulnerableDependencies}</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Vulnerable Deps</p>
            </div>
            <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
              <ServerCog className="mx-auto h-4 w-4 text-amber-600 dark:text-amber-400" />
              <p className="mt-1 text-lg font-bold tabular-nums">{c.misconfigurations}</p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">Misconfigs</p>
            </div>
          </div>
        </div>

        {/* Severity Distribution & Risk Trend Charts */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Open Severity Distribution
            </h2>
            <div className="mt-4 space-y-3">
              {[
                { label: 'Critical', val: c.critical, bar: 'bg-red-600' },
                { label: 'High', val: c.high, bar: 'bg-orange-500' },
                { label: 'Medium', val: c.medium, bar: 'bg-amber-500' },
                { label: 'Low', val: c.low, bar: 'bg-neutral-500' },
              ].map((row) => (
                <div key={row.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <span className="col-span-2 font-semibold text-neutral-700 dark:text-neutral-300">
                    {row.label}
                  </span>
                  <div className="col-span-8 h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <div
                      className={`h-full ${row.bar}`}
                      style={{ width: `${Math.round((row.val / sevTotal) * 100)}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono font-semibold tabular-nums">
                    {row.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Security Risk Trend Across Recent Scans
              </h2>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                Latest {data.riskTrends.length} completed scans
              </span>
            </div>

            {data.riskTrends.length === 0 ? (
              <p className="mt-6 text-xs text-neutral-500 dark:text-neutral-400">
                Run a repository scan to plot security risk trends over time.
              </p>
            ) : (
              <div className="mt-5 grid grid-cols-7 items-end gap-2 h-32">
                {data.riskTrends.map((t, idx) => {
                  const pct = Math.max(12, Math.round((t.total / maxTrend) * 100));
                  return (
                    <div key={`${t.date}-${idx}`} className="flex h-full flex-col items-center justify-end gap-1.5">
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-neutral-700 dark:text-neutral-300">
                        {t.total}
                      </span>
                      <div
                        className="w-full max-w-[36px] rounded-t-md bg-neutral-900 dark:bg-neutral-200 transition-all"
                        style={{ height: `${pct}%` }}
                        title={`${t.label} (${t.date}): ${t.total} findings`}
                      />
                      <span className="w-full truncate text-center text-[10px] text-neutral-500 dark:text-neutral-400">
                        {t.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Top Priority Issues + Recent Scans & Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Prioritised Action Queue
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/security/findings')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
            >
              <span>View all findings</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.topPriorityFindings.length === 0 ? (
            <p className="mt-6 text-sm text-neutral-500 dark:text-neutral-400">
              No unresolved findings in this scope.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
              {data.topPriorityFindings.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onNavigate(`/security/findings/${f.id}`)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 rounded-lg px-2 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SeverityTag severity={f.severity} />
                      <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                        {f.findingCode}
                      </span>
                      <DemoDataMarker isDemo={f.isDemo} />
                    </div>
                    <p className="truncate text-sm font-semibold text-neutral-950 dark:text-white">
                      {f.title}
                    </p>
                    <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {f.repoFullName} · Recommended: {f.priorityAction}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                      {f.priorityScore}
                    </p>
                    <p className="text-[11px] text-neutral-500">{f.priorityBucket}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          {/* Recent Scans */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">Recent Scans</h2>
              <button
                type="button"
                onClick={() => onNavigate('/security/scans')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
              >
                All scans
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {data.recentScans.length === 0 ? (
                <p className="text-xs text-neutral-500">No scans recorded yet.</p>
              ) : (
                data.recentScans.slice(0, 4).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 px-3 py-2.5 text-xs dark:border-neutral-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-neutral-900 dark:text-white">
                        {s.repoName}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {s.scanner} · {s.trigger} · {s.durationMs ? `${s.durationMs}ms` : '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <DemoDataMarker isDemo={s.isDemo} />
                      <StatusTag status={s.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Latest Security Activity */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Latest Security Activity
              </h2>
              <Activity className="h-4 w-4 text-neutral-400" />
            </div>
            <div className="mt-4 space-y-2.5">
              {data.recentActivity.slice(0, 5).map((act) => (
                <div key={act.id} className="text-xs flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                      {act.action}
                    </p>
                    <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                      {act.actorEmail}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-neutral-400">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/security/assistant')}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 py-2 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:hover:bg-neutral-800"
            >
              <Bot className="h-4 w-4" />
              <span>Ask AI Security Assistant</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
