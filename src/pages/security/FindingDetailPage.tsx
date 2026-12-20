import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bot,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { DemoDataMarker, SeverityTag, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface TeamMemberOption {
  userId: number | null;
  invitedEmail: string;
  displayName: string | null;
  status: string;
}

interface FindingDetailData {
  id: number;
  repositoryId: number;
  findingCode: string;
  sourceScanner: string;
  findingType: string;
  title: string;
  severity: string;
  cveId: string | null;
  advisoryUrl: string | null;
  packageOrFile: string;
  installedVersion: string | null;
  fixedVersion: string | null;
  description: string;
  redactedEvidence: string;
  remediation: string;
  priorityScore: number;
  priorityBucket: string;
  priorityAction: string;
  priorityReasonsJson: string;
  status: string;
  assigneeUserId: number | null;
  dueDate: string | null;
  isDemo: boolean;
  firstDetectedAt: string;
  lastDetectedAt: string;
  repository: {
    id: number;
    fullName: string;
    environment: string;
    internetExposed: boolean;
    businessCriticality: string;
  };
  comments: Array<{
    id: number;
    authorEmail: string;
    body: string;
    createdAt: string;
  }>;
  acceptedRisks: Array<{
    id: number;
    reason: string;
    approvedByEmail: string;
    expiresAt: string | null;
    createdAt: string;
  }>;
  similarInOrg: Array<{
    id: number;
    findingCode: string;
    repoFullName: string;
    status: string;
  }>;
}

export function FindingDetailPage({
  findingId,
  onNavigate,
  onAskAssistant,
  onToast,
}: {
  findingId: string;
  onNavigate: (route: AppRoute) => void;
  onAskAssistant: (findingId: number) => void;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [finding, setFinding] = useState<FindingDetailData | null>(null);
  const [members, setMembers] = useState<TeamMemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [acceptReason, setAcceptReason] = useState('');
  const [acceptExpires, setAcceptExpires] = useState('');
  const [showAcceptForm, setShowAcceptForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, tRes] = await Promise.all([
        apiFetch(`/api/security/findings/${findingId}`),
        apiFetch('/api/security/team'),
      ]);
      const fJson = await fRes.json();
      const tJson = await tRes.json();
      if (!fRes.ok) throw new Error(fJson.error || 'Finding not found.');
      setFinding(fJson.finding);
      setAssigneeId(fJson.finding.assigneeUserId ? String(fJson.finding.assigneeUserId) : '');
      setDueDate(fJson.finding.dueDate ?? '');
      setMembers((tJson.members ?? []).filter((m: TeamMemberOption) => m.userId !== null));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load finding.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, findingId, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assigneeUserId: assigneeId ? Number(assigneeId) : null,
          dueDate: dueDate || null,
        }),
      });
      if (!res.ok) throw new Error('Could not update assignment.');
      onToast('Assignment & due date saved.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Assign failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus: string) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error('Could not update status.');
      onToast(`Status updated to ${nextStatus}.`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody }),
      });
      if (!res.ok) throw new Error('Could not post comment.');
      setCommentBody('');
      onToast('Comment added.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Comment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptRisk = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/accept-risk`, {
        method: 'POST',
        body: JSON.stringify({
          reason: acceptReason,
          expiresAt: acceptExpires || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Risk acceptance failed.');
      setShowAcceptForm(false);
      setAcceptReason('');
      onToast('Accepted risk documented and approved.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRescan = async () => {
    if (!finding) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/repositories/${finding.repositoryId}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode: finding.isDemo ? 'demo' : 'real' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Rescan failed.');
      if (json.scanJob?.status === 'failed') {
        onToast(json.scanJob.errorMessage || 'Verification scan failed.', 'error');
      } else {
        onToast('Verification scan completed.', 'success');
      }
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Rescan failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !finding) {
    return <div className="h-72 rounded-2xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />;
  }

  let reasons: string[] = [];
  try {
    reasons = JSON.parse(finding.priorityReasonsJson || '[]');
  } catch {
    reasons = [];
  }

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/security/findings')}
        className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to all findings</span>
      </button>

      {/* Header */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-neutral-500">{finding.findingCode}</span>
              <SeverityTag severity={finding.severity} />
              <StatusTag status={finding.status} />
              <DemoDataMarker isDemo={finding.isDemo} />
              <span className="text-xs text-neutral-500">
                Scanner: {finding.sourceScanner} · Type: {finding.findingType}
              </span>
            </div>
            <h1 className="text-xl font-bold text-neutral-950 dark:text-white">
              {finding.title}
            </h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Repository: <strong>{finding.repository.fullName}</strong> ({finding.repository.environment}) · File/Package:{' '}
              <code className="font-mono">{finding.packageOrFile}</code>
              {finding.cveId ? ` · Advisory: ${finding.cveId}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onAskAssistant(finding.id)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
            >
              <Bot className="h-4 w-4" />
              <span>Ask AI Assistant</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleVerifyRescan()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              <span>Verify via Rescan</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Details */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Vulnerability Details & Redacted Evidence
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
              {finding.description}
            </p>

            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                <p className="text-neutral-500">Installed Version</p>
                <p className="mt-1 font-mono font-semibold">{finding.installedVersion || 'N/A'}</p>
              </div>
              <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                <p className="text-neutral-500">Available Fixed Version</p>
                <p className="mt-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {finding.fixedVersion || 'Check advisory'}
                </p>
              </div>
              <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                <p className="text-neutral-500">First / Last Detected</p>
                <p className="mt-1 font-mono">
                  {new Date(finding.firstDetectedAt).toLocaleDateString()} /{' '}
                  {new Date(finding.lastDetectedAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                Redacted Evidence (Sensitive Values Stripped)
              </p>
              <pre className="mt-1.5 overflow-x-auto rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 font-mono text-xs text-neutral-800 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200">
                {finding.redactedEvidence}
              </pre>
            </div>

            <div>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                Recommended Remediation
              </p>
              <p className="mt-1 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                {finding.remediation}
              </p>
              {finding.advisoryUrl && (
                <a
                  href={finding.advisoryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline dark:text-[#60A5FA]"
                >
                  <span>View Official Advisory</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          {/* Priority Reasoning */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Risk Prioritisation Breakdown
              </h2>
              <span className="font-mono text-sm font-bold">
                Score {finding.priorityScore}/100 · {finding.priorityBucket}
              </span>
            </div>
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Recommended action: {finding.priorityAction}
            </p>
            <ul className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-400 list-disc pl-5">
              {reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          {/* Comments */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Engineering Discussion ({finding.comments.length})
            </h2>
            <form onSubmit={handleAddComment} className="space-y-2">
              <textarea
                rows={2}
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add remediation notes, PR links, or verification comments..."
                className="w-full rounded-xl border border-neutral-300 bg-white p-3 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy || !commentBody.trim()}
                className="rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                Post Comment
              </button>
            </form>
            <div className="space-y-3">
              {finding.comments.map((c) => (
                <div key={c.id} className="rounded-xl border border-neutral-200 p-3 text-xs dark:border-neutral-800">
                  <div className="flex items-center justify-between text-neutral-500">
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">{c.authorEmail}</span>
                    <span>{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="mt-1.5 text-neutral-700 dark:text-neutral-300">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">Workflow Controls</h2>
            <div>
              <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                Status
              </label>
              <select
                value={finding.status}
                disabled={busy}
                onChange={(e) => void handleStatusChange(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="accepted_risk">Accepted Risk</option>
              </select>
            </div>

            <form onSubmit={handleAssign} className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <div>
                <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Assigned Developer
                </label>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId!} value={m.userId!}>
                      {m.displayName ? `${m.displayName} (${m.invitedEmail})` : m.invitedEmail}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Remediation Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-neutral-950 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
              >
                Save Assignment
              </button>
            </form>

            {activeOrg?.role === 'admin' && (
              <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowAcceptForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 hover:underline dark:text-purple-300"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Accept Risk with Documented Approval</span>
                </button>

                {showAcceptForm && (
                  <form onSubmit={handleAcceptRisk} className="mt-3 space-y-2.5">
                    <textarea
                      required
                      minLength={10}
                      rows={3}
                      value={acceptReason}
                      onChange={(e) => setAcceptReason(e.target.value)}
                      placeholder="Document why this risk is acceptable (compensating controls, internal-only scope, etc.)"
                      className="w-full rounded-xl border border-neutral-300 bg-white p-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <input
                      type="date"
                      value={acceptExpires}
                      onChange={(e) => setAcceptExpires(e.target.value)}
                      aria-label="Approval expiry date"
                      className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-purple-700 py-2 text-xs font-semibold text-white hover:opacity-90"
                    >
                      Approve Risk Acceptance
                    </button>
                  </form>
                )}

                {finding.acceptedRisks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {finding.acceptedRisks.map((ar) => (
                      <div key={ar.id} className="rounded-xl border border-purple-200 bg-purple-50/70 p-2.5 text-[11px] dark:border-purple-900 dark:bg-purple-950/30">
                        <p className="font-semibold">Approved by {ar.approvedByEmail}</p>
                        <p className="mt-0.5 text-neutral-700 dark:text-neutral-300">{ar.reason}</p>
                        {ar.expiresAt && <p className="mt-0.5 text-neutral-500">Review by: {ar.expiresAt}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {finding.similarInOrg.length > 0 && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-2 dark:border-neutral-800 dark:bg-[#0F172A]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Similar Advisory in Other Org Repos
              </h3>
              {finding.similarInOrg.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onNavigate(`/security/findings/${s.id}`)}
                  className="block w-full rounded-lg border border-neutral-200 p-2.5 text-left text-xs hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
                >
                  <p className="font-semibold">{s.repoFullName}</p>
                  <p className="text-[11px] text-neutral-500">{s.findingCode} · {s.status}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
