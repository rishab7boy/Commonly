import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Info,
  Layers,
  Search,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import {
  DemoDataMarker,
  OverdueBadge,
  SeverityTag,
  StatusTag,
} from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface FindingRow {
  id: number;
  findingCode: string;
  title: string;
  severity: string;
  findingType: string;
  sourceScanner: string;
  cveId: string | null;
  packageOrFile: string;
  fixedVersion: string | null;
  priorityScore: number;
  priorityBucket: string;
  priorityAction: string;
  priorityReasonsJson: string;
  mergedCount: number;
  team: string;
  status: string;
  dueDate: string | null;
  isDemo: boolean;
  repoFullName: string;
  repoEnvironment?: string;
  assigneeUserId: number | null;
  assigneeEmail: string | null;
  assigneeName: string | null;
  firstDetectedAt: string;
  lastDetectedAt: string;
}

interface SavedView {
  id: number;
  name: string;
  filtersJson: string;
}

interface TeamMemberOption {
  userId: number | null;
  invitedEmail: string;
  displayName: string | null;
}

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

function parseReasons(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function FindingsPage({
  onNavigate,
}: {
  onNavigate: (route: AppRoute) => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [team, setTeam] = useState('all');
  const [ownerId, setOwnerId] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [demoFilter, setDemoFilter] = useState<'all' | 'real' | 'demo'>('all');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<FindingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [teams, setTeams] = useState<string[]>([]);
  const [members, setMembers] = useState<TeamMemberOption[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [newViewName, setNewViewName] = useState('');
  const [showSaveView, setShowSaveView] = useState(false);
  const [explainedFinding, setExplainedFinding] = useState<FindingRow | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const [tRes, mRes, vRes] = await Promise.all([
        apiFetch('/api/security/teams'),
        apiFetch('/api/security/team'),
        apiFetch('/api/security/saved-views'),
      ]);
      if (tRes.ok) {
        const j = await tRes.json();
        setTeams(j.teams ?? []);
      }
      if (mRes.ok) {
        const j = await mRes.json();
        setMembers((j.members ?? []).filter((m: TeamMemberOption) => m.userId !== null));
      }
      if (vRes.ok) {
        const j = await vRes.json();
        setSavedViews(j.views ?? []);
      }
    } catch {
      // keep inbox usable even if meta fails
    }
  }, [apiFetch]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        search,
        severity,
        status,
        type,
        team,
        ownerId,
        overdue: overdueOnly ? 'true' : 'false',
        unassigned: unassignedOnly ? 'true' : 'false',
        demo: demoFilter,
        page: String(page),
        pageSize: '20',
      });
      const res = await apiFetch(`/api/security/findings?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load Risk Inbox.');
      setItems(json.items ?? []);
      setTotal(json.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch findings.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, demoFilter, overdueOnly, ownerId, page, search, severity, status, team, type, unassignedOnly]);

  useEffect(() => {
    if (activeOrg) {
      void load();
      void loadMeta();
    }
  }, [activeOrg, load, loadMeta]);

  const handleSaveView = async () => {
    const trimmed = newViewName.trim();
    if (!trimmed) return;
    const res = await apiFetch('/api/security/saved-views', {
      method: 'POST',
      body: JSON.stringify({
        name: trimmed,
        filters: { search, severity, status, type, team, ownerId, overdueOnly, unassignedOnly, demoFilter },
      }),
    });
    if (res.ok) {
      setNewViewName('');
      setShowSaveView(false);
      void loadMeta();
    }
  };

  const handleApplyView = (view: SavedView) => {
    try {
      const f = JSON.parse(view.filtersJson || '{}');
      setSearch(f.search || '');
      setSeverity(f.severity || 'all');
      setStatus(f.status || 'all');
      setType(f.type || 'all');
      setTeam(f.team || 'all');
      setOwnerId(f.ownerId || 'all');
      setOverdueOnly(Boolean(f.overdueOnly));
      setUnassignedOnly(Boolean(f.unassignedOnly));
      setDemoFilter(f.demoFilter || 'all');
      setPage(1);
    } catch {
      // ignore malformed filter JSON
    }
  };

  const handleDeleteView = async (id: number) => {
    await apiFetch(`/api/security/saved-views/${id}`, { method: 'DELETE' });
    void loadMeta();
  };

  const resetFilters = () => {
    setSearch('');
    setSeverity('all');
    setStatus('all');
    setType('all');
    setTeam('all');
    setOwnerId('all');
    setOverdueOnly(false);
    setUnassignedOnly(false);
    setDemoFilter('all');
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / 20));
  const mergedDuplicatesInPage = items.reduce(
    (sum, item) => sum + Math.max(0, (item.mergedCount || 1) - 1),
    0
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Risk Inbox
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Deduplicated findings ranked by plain-English “Fix this first” urgency. Every score shows its reasons.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {mergedDuplicatesInPage > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-900 bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-950 dark:border-neutral-500 dark:bg-neutral-800 dark:text-white">
              <Layers className="h-3.5 w-3.5" />
              {mergedDuplicatesInPage} duplicate alert{mergedDuplicatesInPage === 1 ? '' : 's'} merged
            </span>
          )}
          {activeOrg?.role !== 'viewer' && (
            <button
              type="button"
              onClick={() => setShowSaveView((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Save view</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Views Strip */}
      {(savedViews.length > 0 || showSaveView) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#111111]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 mr-1">
            Saved views:
          </span>
          {savedViews.map((v) => (
            <div
              key={v.id}
              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
            >
              <button type="button" onClick={() => handleApplyView(v)} className="hover:underline">
                {v.name}
              </button>
              <button
                type="button"
                aria-label={`Delete view ${v.name}`}
                onClick={() => void handleDeleteView(v.id)}
                className="text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
          {showSaveView && (
            <div className="flex items-center gap-2 ml-auto">
              <input
                type="text"
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="e.g. My overdue criticals"
                className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleSaveView()}
                className="rounded-lg bg-neutral-950 px-3 py-1 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
              >
                Save
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-[#111111]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              aria-label="Search risks"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search title, asset, CVE, team, or CMN-ID..."
              className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
          </div>

          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(e) => { setPage(1); setSeverity(e.target.value); }}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => { setPage(1); setStatus(e.target.value); }}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All statuses</option>
            <option value="active">Open + In progress</option>
            <option value="open">Open</option>
            <option value="in_progress">In progress</option>
            <option value="fixed">Fixed</option>
            <option value="verified">Verified</option>
            <option value="accepted_risk">Accepted risk</option>
          </select>

          <select
            aria-label="Filter by team"
            value={team}
            onChange={(e) => { setPage(1); setTeam(e.target.value); }}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All teams</option>
            <option value="unassigned">No team assigned</option>
            {teams.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            aria-label="Filter by owner"
            value={ownerId}
            onChange={(e) => { setPage(1); setOwnerId(e.target.value); }}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All owners</option>
            <option value="unassigned">Unassigned only</option>
            {members.map((m) => (
              <option key={m.userId!} value={String(m.userId)}>
                {m.displayName || m.invitedEmail}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            aria-label="Filter by risk type"
            value={type}
            onChange={(e) => { setPage(1); setType(e.target.value); }}
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All types</option>
            <option value="vulnerability">Dependencies</option>
            <option value="secret">Exposed secrets</option>
            <option value="misconfiguration">Misconfigurations</option>
          </select>

          <select
            aria-label="Filter by data source"
            value={demoFilter}
            onChange={(e) => { setPage(1); setDemoFilter(e.target.value as 'all' | 'real' | 'demo'); }}
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          >
            <option value="all">All sources</option>
            <option value="real">Real scans only</option>
            <option value="demo">Sample data only</option>
          </select>

          <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-neutral-800 dark:text-neutral-200">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => { setPage(1); setOverdueOnly(e.target.checked); }}
              className="rounded border-neutral-400"
            />
            <span>Overdue SLA only</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-neutral-800 dark:text-neutral-200">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(e) => { setPage(1); setUnassignedOnly(e.target.checked); }}
              className="rounded border-neutral-400"
            />
            <span>Unassigned only</span>
          </label>

          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto text-xs font-semibold underline underline-offset-2 text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            Reset filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-xs font-medium text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Unified Risk Inbox Table */}
      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden dark:border-neutral-800 dark:bg-[#111111]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-[#F7F7F5] text-neutral-700 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Fix this first</th>
                <th className="px-4 py-3 font-semibold">Risk & Asset</th>
                <th className="px-4 py-3 font-semibold">Type / Source</th>
                <th className="px-4 py-3 font-semibold">Severity</th>
                <th className="px-4 py-3 font-semibold">Owner & Team</th>
                <th className="px-4 py-3 font-semibold">Status & SLA</th>
                <th className="px-4 py-3 font-semibold">Age</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-neutral-500">
                    Loading Risk Inbox...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center space-y-2">
                    <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                      No risks match these filters.
                    </p>
                    <p className="text-xs text-neutral-500">
                      Either everything is clean, or your filters are a bit too enthusiastic.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((f) => {
                  const age = daysSince(f.firstDetectedAt);
                  const reasons = parseReasons(f.priorityReasonsJson);
                  return (
                    <tr
                      key={f.id}
                      onClick={() => onNavigate(`/security/findings/${f.id}`)}
                      className="cursor-pointer hover:bg-[#F7F7F5] dark:hover:bg-neutral-900/60"
                    >
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                            {f.priorityScore}
                          </span>
                          <span className="text-[11px] font-medium text-neutral-500">/100</span>
                          <button
                            type="button"
                            aria-label={`Why score ${f.priorityScore} for ${f.findingCode}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExplainedFinding(f);
                            }}
                            className="rounded p-0.5 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
                          >
                            <Info className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                          {reasons[0] || f.priorityBucket}
                        </p>
                      </td>

                      <td className="px-4 py-3 max-w-md align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-semibold text-neutral-500">
                            {f.findingCode}
                          </span>
                          <DemoDataMarker isDemo={f.isDemo} />
                          {f.mergedCount > 1 && (
                            <span className="rounded border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                              {f.mergedCount - 1} duplicate{f.mergedCount - 1 === 1 ? '' : 's'} merged
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-semibold text-neutral-950 dark:text-white">
                          {f.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                          {f.repoFullName} · <code className="font-mono">{f.packageOrFile}</code>
                        </p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <p className="capitalize font-medium text-neutral-900 dark:text-neutral-100">
                          {f.findingType}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-neutral-500">
                          {f.sourceScanner}
                        </p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <SeverityTag severity={f.severity} />
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        {f.assigneeUserId ? (
                          <p className="font-medium text-neutral-900 dark:text-neutral-100">
                            {f.assigneeName || f.assigneeEmail}
                          </p>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                            <UserX className="h-3 w-3" />
                            Unassigned
                          </span>
                        )}
                        <p className="mt-1 text-[11px] text-neutral-500">
                          {f.team || 'No team'}
                        </p>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <div className="flex flex-col items-start gap-1">
                          <StatusTag status={f.status} />
                          <OverdueBadge dueDate={f.dueDate} status={f.status} />
                          {f.dueDate && (
                            <span className="font-mono text-[10px] text-neutral-500">
                              Due {f.dueDate}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap align-top font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                        {age}d
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          <span>
            Showing {items.length} of <strong className="tabular-nums">{total}</strong> risk{total === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-neutral-300 p-1.5 disabled:opacity-40 dark:border-neutral-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-neutral-300 p-1.5 disabled:opacity-40 dark:border-neutral-700"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Explainable Score Modal */}
      {explainedFinding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 p-4"
          onClick={() => setExplainedFinding(null)}
        >
          <div
            role="dialog"
            aria-label="Why this score"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-neutral-300 bg-white p-6 space-y-4 dark:border-neutral-700 dark:bg-[#141414]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-neutral-500">{explainedFinding.findingCode}</p>
                <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                  Why this ranks {explainedFinding.priorityScore}/100
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close score breakdown"
                onClick={() => setExplainedFinding(null)}
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              No black-box math. Here is every plain-English factor that produced this score:
            </p>
            <ul className="space-y-2 text-xs text-neutral-800 dark:text-neutral-200 list-disc pl-5">
              {parseReasons(explainedFinding.priorityReasonsJson).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  const id = explainedFinding.id;
                  setExplainedFinding(null);
                  onNavigate(`/security/findings/${id}`);
                }}
                className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
              >
                Open risk & playbook
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
