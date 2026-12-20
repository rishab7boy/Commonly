import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, FileBarChart2, FileText, Loader2 } from 'lucide-react';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import { downloadBytes, generateA4TextPdf } from '../../utils/pdfExport';

interface SavedReport {
  id: number;
  title: string;
  reportType: string;
  includesDemo: boolean;
  snapshotJson: string;
  createdAt: string;
}

export function ReportsPage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [reportsList, setReportsList] = useState<SavedReport[]>([]);
  const [title, setTitle] = useState('Monthly Security Posture Report');
  const [reportType, setReportType] = useState<'executive' | 'compliance' | 'technical'>('executive');
  const [includeDemo, setIncludeDemo] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const res = await apiFetch('/api/security/reports');
    const json = await res.json();
    if (res.ok) setReportsList(json.reports ?? []);
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiFetch('/api/security/reports', {
        method: 'POST',
        body: JSON.stringify({ title, reportType, includeDemo }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not generate report.');
      onToast('Security report snapshot generated.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Generation error.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const formatReportText = (rep: SavedReport): string => {
    const snap = JSON.parse(rep.snapshotJson || '{}');
    const c = snap.summaryCounts || {};
    const lines: string[] = [
      `Organisation: ${snap.organisationName || activeOrg?.orgName || 'Workspace'}`,
      `Report Type: ${rep.reportType.toUpperCase()}`,
      `Generated At: ${new Date(rep.createdAt).toISOString()}`,
      `Data Scope Disclosure: ${
        rep.includesDemo
          ? `Includes Demonstration Data (${snap.demoFindingsCount ?? 0} demo findings, ${snap.realFindingsCount ?? 0} real findings).`
          : `Verified Real Scan Findings Only (${snap.realFindingsCount ?? 0} real findings; demonstration data excluded).`
      }`,
      '',
      '1. SUMMARY METRICS',
      `- Connected Repositories: ${c.connectedRepos ?? 0}`,
      `- Total Findings: ${c.totalFindings ?? 0}`,
      `- Critical (Open): ${c.critical ?? 0}`,
      `- High (Open): ${c.high ?? 0}`,
      `- Medium (Open): ${c.medium ?? 0}`,
      `- Low (Open): ${c.low ?? 0}`,
      `- Exposed Secrets: ${c.exposedSecrets ?? 0}`,
      `- Vulnerable Dependencies: ${c.vulnerableDependencies ?? 0}`,
      `- Infrastructure Misconfigurations: ${c.misconfigurations ?? 0}`,
      `- Resolved Issues: ${c.resolvedCount ?? 0}`,
      `- Unresolved Issues: ${c.unresolvedCount ?? 0}`,
      `- Accepted Risk Issues: ${c.acceptedRiskCount ?? 0}`,
      `- Overdue Issues: ${c.overdueCount ?? 0}`,
      '',
      '2. TRANSPARENT HEALTH OVERVIEW',
      `- Calculated Posture Score: ${snap.health?.score !== null && snap.health?.score !== undefined ? `${snap.health.score}/100` : 'N/A'} (${snap.health?.statusLabel || 'N/A'})`,
      `- Formula: ${snap.health?.formulaDescription || 'Standard weighted deduction'}`,
      '',
      '3. REPOSITORY SECURITY STATUS',
      ...((snap.repositories as Array<Record<string, unknown>>) || []).map((r) => {
        const oc = (r.openCounts || {}) as Record<string, number>;
        return `- ${r.fullName} [${r.environment}] ${r.isDemo ? '(DEMO)' : '(REAL)'}: Total Open ${oc.total ?? 0} (C:${oc.critical ?? 0}, H:${oc.high ?? 0}, M:${oc.medium ?? 0}, L:${oc.low ?? 0})`;
      }),
      '',
      '4. RECENT SCANS',
      ...((snap.recentScans as Array<Record<string, unknown>>) || []).slice(0, 8).map(
        (s) => `- ${s.repoName} | ${s.scanner} | ${s.status} | ${s.isDemo ? 'DEMO' : 'REAL'} | ${s.createdAt}`
      ),
    ];
    return lines.join('\n').replace(/[^\x20-\x7E\n]/g, '-');
  };

  const handleDownloadPdf = async (rep: SavedReport) => {
    try {
      const bodyText = formatReportText(rep);
      const pdfBytes = await generateA4TextPdf({
        headerLabel: 'COMMONLY SECURITY - RISK INTELLIGENCE REPORT',
        title: rep.title.replace(/[^\x20-\x7E]/g, '-'),
        bodyText,
        footerNote: rep.includesDemo
          ? 'Includes labelled DEMO findings. Verify real repositories for compliance sign-off.'
          : 'Generated strictly from verified non-demo repository scans.',
      });
      downloadBytes(pdfBytes, `commonly-security-report-${rep.id}.pdf`);
      onToast('Downloaded A4 PDF report.', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF export failed.', 'error');
    }
  };

  const handleDownloadJson = (rep: SavedReport) => {
    const encoder = new TextEncoder();
    downloadBytes(
      encoder.encode(JSON.stringify(JSON.parse(rep.snapshotJson || '{}'), null, 2)),
      `commonly-security-report-${rep.id}.json`,
      'application/json'
    );
    onToast('Downloaded JSON report.', 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          Security Reports
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Generate executive and technical posture snapshots with clear separation between real scan outputs and demonstration data.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
      >
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Generate New Report Snapshot
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Report Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Report Format Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as 'executive' | 'compliance' | 'technical')}
              className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            >
              <option value="executive">Executive Overview</option>
              <option value="technical">Technical Remediation</option>
              <option value="compliance">Compliance Evidence</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
          />
          <span>
            Include Demonstration Mode findings (explicitly labelled DEMO in the exported report)
          </span>
        </label>

        <button
          type="submit"
          disabled={creating}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-neutral-950 px-5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-neutral-950"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart2 className="h-4 w-4" />}
          <span>Create Report Snapshot</span>
        </button>
      </form>

      {/* Saved Reports List */}
      <div className="space-y-4">
        {reportsList.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500 dark:border-neutral-800 dark:bg-[#0F172A]">
            No reports generated yet. Create your first security report snapshot above.
          </div>
        ) : (
          reportsList.map((rep) => {
            const snap = JSON.parse(rep.snapshotJson || '{}');
            const c = snap.summaryCounts || {};
            return (
              <div
                key={rep.id}
                className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                        {rep.title}
                      </h3>
                      <span className="rounded-md border border-neutral-300 px-2 py-0.5 text-[10px] font-semibold uppercase dark:border-neutral-700">
                        {rep.reportType}
                      </span>
                      {rep.includesDemo ? (
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          INCLUDES DEMO DATA
                        </span>
                      ) : (
                        <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                          REAL SCANS ONLY
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-neutral-500">
                      Generated {new Date(rep.createdAt).toLocaleString()} · Health Score:{' '}
                      <strong>{snap.health?.score ?? 'N/A'}</strong>/100
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadPdf(rep)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download A4 PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadJson(rep)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-center text-xs dark:border-neutral-800 dark:bg-neutral-900">
                  <div>
                    <p className="font-mono font-bold tabular-nums">{c.connectedRepos ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">Repos</p>
                  </div>
                  <div>
                    <p className="font-mono font-bold tabular-nums">{c.totalFindings ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">Total</p>
                  </div>
                  <div>
                    <p className="font-mono font-bold text-red-600 tabular-nums">{c.critical ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">Critical</p>
                  </div>
                  <div>
                    <p className="font-mono font-bold text-orange-600 tabular-nums">{c.high ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">High</p>
                  </div>
                  <div>
                    <p className="font-mono font-bold text-emerald-600 tabular-nums">{c.resolvedCount ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">Resolved</p>
                  </div>
                  <div>
                    <p className="font-mono font-bold tabular-nums">{c.overdueCount ?? 0}</p>
                    <p className="text-[11px] text-neutral-500">Overdue</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
