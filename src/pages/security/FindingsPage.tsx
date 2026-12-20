import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { DemoDataMarker, SeverityTag, StatusTag } from '../../components/security/SecurityIndicators';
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
  status: string;
  dueDate: string | null;
  isDemo: boolean;
  repoFullName: string;
  assigneeEmail: string | null;
  assigneeName: string | null;
  firstDetectedAt: string;
  lastDetectedAt: string;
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
  const [demoFilter, setDemoFilter] = useState<'all' | 'real' | 'demo'>('all');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<FindingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        search,
        severity,
        status,
        type,
        demo: demoFilter,
        page: String(page),
        pageSize: '20',
      });
      const res = await apiFetch(`/api/security/findings?${qs.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setItems(json.items ?? []);
        setTotal(json.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, demoFilter, page, search, severity, status, type]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Security Findings
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Normalized vulnerabilities, exposed secrets, and infrastructure misconfigurations ranked by business risk.
        </p>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="lg:col-span-2 relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search CVE, package, title, CMN-ID..."
            className="w-full rounded-xl border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          />
        </div>

        <select
          value={severity}
          onChange={(e) => {
            setPage(1);
            setSeverity(e.target.value);
          }}
          className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="accepted_risk">Accepted Risk</option>
        </select>

        <select
          value={type}
          onChange={(e) => {
            setPage(1);
            setType(e.target.value);
          }}
          className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          <option value="all">All Categories</option>
          <option value="vulnerability">Vulnerable Dependencies</option>
          <option value="secret">Exposed Secrets</option>
          <option value="misconfiguration">Misconfigurations</option>
        </select>

        <select
          value={demoFilter}
          onChange={(e) => {
            setPage(1);
            setDemoFilter(e.target.value as 'all' | 'real' | 'demo');
          }}
          className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          <option value="all">All Data Sources</option>
          <option value="real">Real Scans Only</option>
          <option value="demo">Demonstration Mode</option>
        </select>
      </div>

      {/* Findings Table */}
      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Finding ID</th>
                <th className="px-4 py-3 font-semibold">Severity</th>
                <th className="px-4 py-3 font-semibold">Vulnerability & Package / File</th>
                <th className="px-4 py-3 font-semibold">Repository</th>
                <th className="px-4 py-3 font-semibold">Priority</th>
                <th className="px-4 py-3 font-semibold">Assignee</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                    Loading findings...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-neutral-500">
                    No findings match your current filters.
                  </td>
                </tr>
              ) : (
                items.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => onNavigate(`/security/findings/${f.id}`)}
                    className="cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                  >
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {f.findingCode}
                      <div className="mt-1">
                        <DemoDataMarker isDemo={f.isDemo} />
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <SeverityTag severity={f.severity} />
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <p className="font-semibold text-neutral-950 dark:text-white">{f.title}</p>
                      <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                        {f.packageOrFile} {f.cveId ? `· ${f.cveId}` : ''}
                        {f.fixedVersion ? ` · Fix: ${f.fixedVersion}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-neutral-700 dark:text-neutral-300">
                      {f.repoFullName}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono font-semibold tabular-nums">{f.priorityScore} · {f.priorityBucket}</p>
                      <p className="text-[11px] text-neutral-500">{f.priorityAction}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-neutral-600 dark:text-neutral-400">
                      {f.assigneeName || f.assigneeEmail || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusTag status={f.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
          <span>
            Showing {items.length} of <strong className="tabular-nums">{total}</strong> findings
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-neutral-200 p-1.5 disabled:opacity-40 dark:border-neutral-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-neutral-200 p-1.5 disabled:opacity-40 dark:border-neutral-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
