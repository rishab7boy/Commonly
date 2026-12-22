import { useCallback, useEffect, useState } from 'react';
import { Download, History, Search, Trash2 } from 'lucide-react';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface AuditRow {
  id: number;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  detailsJson: string;
  createdAt: string;
}

export function AuditDataPage({
  onNavigate,
  onToast,
}: {
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg, refreshProfile } = useSecurityAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const isAdmin = activeOrg?.role === 'admin';
  const isLeadOrAdmin = isAdmin || activeOrg?.role === 'security_lead';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (actionFilter.trim()) qs.set('action', actionFilter.trim());
      if (actorFilter.trim()) qs.set('actor', actorFilter.trim());
      const res = await apiFetch(`/api/security/audit-logs?${qs.toString()}`);
      if (res.ok) {
        const j = await res.json();
        setLogs(j.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [actionFilter, actorFilter, apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const handleExportCsv = async () => {
    const qs = new URLSearchParams();
    if (actionFilter.trim()) qs.set('action', actionFilter.trim());
    if (actorFilter.trim()) qs.set('actor', actorFilter.trim());
    const res = await apiFetch(`/api/security/audit-logs/export?${qs.toString()}`);
    if (!res.ok) {
      onToast('Security Lead or Admin permission required to export audit CSV.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commonly-audit-log.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Audit log CSV exported.', 'success');
  };

  const handleExportWorkspace = async () => {
    const res = await apiFetch('/api/security/workspace/export');
    if (!res.ok) {
      onToast('Admin permission required to export workspace data.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `commonly-workspace-export.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Workspace JSON export downloaded.', 'success');
  };

  const handleClearSampleData = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/sample-data', { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not clear sample data.');
      onToast('All Sample data records cleared from this workspace.', 'success');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Clear failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/workspace', {
        method: 'DELETE',
        body: JSON.stringify({ confirmName: deleteConfirm }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not delete workspace.');
      onToast('Workspace permanently deleted.', 'success');
      await refreshProfile();
      onNavigate('/onboarding');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Immutable Audit Log & Data Controls
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Append-only log of workspace actions (who, what, when), CSV export, sample-data cleanup, and workspace deletion.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isLeadOrAdmin && (
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Audit CSV</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => void handleExportWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export All Data (JSON)</span>
            </button>
          )}
        </div>
      </div>

      {/* Audit filters */}
      <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#111111]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g. finding.assigned, role_updated)"
            className="w-full rounded-lg border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
          />
        </div>
        <input
          type="text"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          placeholder="Filter by actor email"
          className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        />
      </div>

      {/* Log table */}
      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden dark:border-neutral-800 dark:bg-[#111111]">
        <div className="flex items-center gap-2 border-b border-neutral-200 bg-[#F7F7F5] px-4 py-2.5 text-xs font-semibold dark:border-neutral-800 dark:bg-neutral-900">
          <History className="h-3.5 w-3.5" />
          <span>Audit Events ({logs.length})</span>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                <th className="px-4 py-2.5 font-semibold">Actor</th>
                <th className="px-4 py-2.5 font-semibold">Action</th>
                <th className="px-4 py-2.5 font-semibold">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-neutral-500">Loading audit events...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-neutral-500">No matching events.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono text-[11px] whitespace-nowrap text-neutral-500">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{l.actorEmail}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold">{l.action}</td>
                    <td className="px-4 py-2.5 text-neutral-600 dark:text-neutral-400">
                      {l.resourceType} #{l.resourceId}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Data hygiene & danger zone */}
      {isLeadOrAdmin && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#111111]">
            <h2 className="text-sm font-bold text-neutral-950 dark:text-white">Clear Sample Data</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Removes every record marked <span className="font-mono font-semibold">Sample data</span> (demo repos, sample Answer Library entries, controls, and tasks). Real scan data stays untouched.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClearSampleData()}
              className="rounded-lg border border-neutral-950 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-950 hover:bg-neutral-100 dark:border-neutral-300 dark:bg-neutral-900 dark:text-white"
            >
              Clear all sample data
            </button>
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-red-300 bg-red-50/60 p-5 space-y-3 dark:border-red-900 dark:bg-red-950/30">
              <div className="flex items-center gap-2 text-red-900 dark:text-red-200">
                <Trash2 className="h-4 w-4" />
                <h2 className="text-sm font-bold">Delete My Workspace</h2>
              </div>
              <p className="text-xs text-red-900/90 dark:text-red-200/90">
                Permanently deletes <strong>{activeOrg?.orgName}</strong> and all linked findings, playbooks, answers, controls, and audit logs. Export your data first.
              </p>
              <input
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder={`Type "${activeOrg?.orgName}" to confirm`}
                className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs dark:border-red-800 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="button"
                disabled={busy || deleteConfirm !== activeOrg?.orgName}
                onClick={() => void handleDeleteWorkspace()}
                className="rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Permanently delete workspace
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
