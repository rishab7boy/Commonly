import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckSquare,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Square,
  Ticket,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ComingSoonBadge,
  DemoDataMarker,
  OverdueBadge,
  SeverityTag,
  StatusTag,
} from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

interface TeamMemberOption {
  userId: number | null;
  invitedEmail: string;
  displayName: string | null;
}

interface PlaybookStep {
  id: string;
  label: string;
  detail: string;
  completed: boolean;
  completedByEmail: string | null;
  completedAt: string | null;
}

interface PlaybookRun {
  id: number;
  playbookType: string;
  steps: PlaybookStep[];
  startedByEmail: string;
  completedAt: string | null;
}

interface PlaybookDefinition {
  type: string;
  title: string;
  summary: string;
}

interface TicketDraft {
  provider: 'jira' | 'github';
  stubNotice: string;
  title: string;
  bodyMarkdown: string;
  labels: string[];
  owner: string;
  dueDate: string;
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
  mergedCount: number;
  team: string;
  status: string;
  ageDays: number;
  assigneeUserId: number | null;
  assigneeEmail: string | null;
  assigneeName: string | null;
  dueDate: string | null;
  escalatedAt: string | null;
  escalatedToEmail: string;
  isDemo: boolean;
  rotationConfirmedAt?: string | null;
  firstDetectedAt: string;
  lastDetectedAt: string;
  explainableFactors?: Array<{ factor: string; points: number; explanation: string }>;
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
  timeline?: Array<{
    id: string;
    kind: 'activity' | 'comment';
    actorEmail: string;
    summary: string;
    details: string;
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
  const [teamInput, setTeamInput] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [acceptReason, setAcceptReason] = useState('');
  const [acceptExpires, setAcceptExpires] = useState('');
  const [showAcceptForm, setShowAcceptForm] = useState(false);
  const [escalateEmail, setEscalateEmail] = useState('');
  const [escalateNote, setEscalateNote] = useState('');

  const [playbookDefs, setPlaybookDefs] = useState<Record<string, PlaybookDefinition>>({});
  const [suggestedPlaybook, setSuggestedPlaybook] = useState('dependency_upgrade');
  const [playbookRuns, setPlaybookRuns] = useState<PlaybookRun[]>([]);
  const [selectedPlaybookType, setSelectedPlaybookType] = useState('dependency_upgrade');
  const [ticketDraft, setTicketDraft] = useState<TicketDraft | null>(null);
  const [ownerSuggestion, setOwnerSuggestion] = useState<{
    suggestedMember: { userId: number; email: string; displayName: string; username?: string | null } | null;
    source: 'codeowners' | 'git_history' | 'none';
    reason: string;
    matchedRule?: string;
  } | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);

  const isLeadOrAdmin = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';
  const canWrite = activeOrg?.role !== 'viewer';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, tRes, pRes] = await Promise.all([
        apiFetch(`/api/security/findings/${findingId}`),
        apiFetch('/api/security/team'),
        apiFetch(`/api/security/findings/${findingId}/playbook`),
      ]);
      const fJson = await fRes.json();
      const tJson = await tRes.json();
      if (!fRes.ok) throw new Error(fJson.error || 'Finding not found.');
      setFinding(fJson.finding);
      setAssigneeId(fJson.finding.assigneeUserId ? String(fJson.finding.assigneeUserId) : '');
      setTeamInput(fJson.finding.team || '');
      setDueDate(fJson.finding.dueDate ?? '');
      setMembers((tJson.members ?? []).filter((m: TeamMemberOption) => m.userId !== null));

      if (pRes.ok) {
        const pJson = await pRes.json();
        setPlaybookDefs(pJson.definitions ?? {});
        setSuggestedPlaybook(pJson.suggestedType || 'dependency_upgrade');
        setSelectedPlaybookType(pJson.suggestedType || 'dependency_upgrade');
        setPlaybookRuns(pJson.runs ?? []);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load risk.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, findingId, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!finding) return;
    let cancelled = false;
    setSuggestionLoading(true);
    apiFetch(`/api/security/findings/${findingId}/owner-suggestion`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.suggestion) {
          setOwnerSuggestion(json.suggestion);
        }
      })
      .catch(() => {
        if (!cancelled) setOwnerSuggestion(null);
      })
      .finally(() => {
        if (!cancelled) setSuggestionLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, finding, findingId]);

  const handleConfirmSuggestedOwner = async () => {
    if (!ownerSuggestion?.suggestedMember) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assigneeUserId: ownerSuggestion.suggestedMember.userId,
          team: teamInput.trim(),
          dueDate: dueDate || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not assign suggested owner.');
      onToast(
        `Assigned to ${ownerSuggestion.suggestedMember.displayName || ownerSuggestion.suggestedMember.email}.`,
        'success'
      );
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Assign failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({
          assigneeUserId: assigneeId ? Number(assigneeId) : null,
          team: teamInput.trim(),
          dueDate: dueDate || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not update assignment.');
      onToast('Owner, team & SLA due date saved.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Assign failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (nextStatus === 'accepted_risk') {
      setShowAcceptForm(true);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not update status.');
      onToast(`Status updated to ${nextStatus.replace('_', ' ')}.`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRotation = async () => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/confirm-rotation`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not confirm secret rotation.');
      onToast('Secret rotation confirmed and logged.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Rotation confirmation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEscalate = async (e: FormEvent) => {
    e.preventDefault();
    if (!escalateEmail.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/escalate`, {
        method: 'POST',
        body: JSON.stringify({ managerEmail: escalateEmail, note: escalateNote }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Escalation failed.');
      setEscalateEmail('');
      setEscalateNote('');
      onToast(json.deliveryNotice || 'Escalated in notification centre.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Escalation error.', 'error');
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
          expiresAt: acceptExpires,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Risk acceptance failed.');
      setShowAcceptForm(false);
      setAcceptReason('');
      setAcceptExpires('');
      onToast('Accepted risk documented with expiry date.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStartPlaybook = async () => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/playbook/start`, {
        method: 'POST',
        body: JSON.stringify({ playbookType: selectedPlaybookType }),
      });
      if (!res.ok) throw new Error('Could not start playbook.');
      onToast('Remediation playbook started.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Playbook error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePlaybookStep = async (runId: number, stepId: string, completed: boolean) => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/playbook/step`, {
        method: 'PATCH',
        body: JSON.stringify({ runId, stepId, completed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not update step.');
      setPlaybookRuns((prev) => prev.map((r) => (r.id === runId ? json.run : r)));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Step update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateTicket = async (provider: 'jira' | 'github') => {
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/findings/${findingId}/ticket-stub`, {
        method: 'POST',
        body: JSON.stringify({ provider }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not generate ticket draft.');
      setTicketDraft(json.ticket);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Ticket error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTicket = async () => {
    if (!ticketDraft) return;
    await navigator.clipboard.writeText(`# ${ticketDraft.title}\n\n${ticketDraft.bodyMarkdown}`);
    onToast('Ticket markdown copied to clipboard.', 'success');
  };

  const handleVerifyRescan = async () => {
    if (!finding) return;
    if (finding.isDemo) {
      onToast('This is a sample placeholder finding. Add a real GitHub repo on Repositories to run a live verification scan.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/repositories/${finding.repositoryId}/scan`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'real' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Rescan failed.');
      onToast(
        json.scanJob?.status === 'failed'
          ? json.scanJob.errorMessage || 'Verification scan failed.'
          : 'Live verification scan completed.',
        json.scanJob?.status === 'failed' ? 'error' : 'success'
      );
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Rescan failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !finding) {
    return <div className="h-72 rounded-xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />;
  }

  let reasons: string[] = [];
  try {
    reasons = JSON.parse(finding.priorityReasonsJson || '[]');
  } catch {
    reasons = [];
  }

  const timeline = finding.timeline ?? [];

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/security/findings')}
        className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Risk Inbox</span>
      </button>

      {/* Header */}
      <div className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#111111]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-neutral-500">{finding.findingCode}</span>
              <SeverityTag severity={finding.severity} />
              <StatusTag status={finding.status} />
              <OverdueBadge dueDate={finding.dueDate} status={finding.status} />
              <DemoDataMarker isDemo={finding.isDemo} />
              {!finding.assigneeUserId && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                  <UserX className="h-3 w-3" /> Unassigned
                </span>
              )}
              {finding.mergedCount > 1 && (
                <span className="rounded border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  {finding.mergedCount - 1} duplicate alert{finding.mergedCount - 1 === 1 ? '' : 's'} merged
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-neutral-950 dark:text-white">{finding.title}</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {finding.repository.fullName} ({finding.repository.environment}) ·{' '}
              <code className="font-mono">{finding.packageOrFile}</code> · Open {finding.ageDays}d
              {finding.team ? ` · Team: ${finding.team}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onAskAssistant(finding.id)}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-neutral-950 px-3.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
            >
              <Bot className="h-4 w-4" />
              <span>Ask AI</span>
            </button>
            {canWrite && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGenerateTicket('github')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  <span>Create ticket</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleVerifyRescan()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  <span>Verify via rescan</span>
                </button>
              </>
            )}
            {finding.findingType === 'secret' && isLeadOrAdmin && !finding.rotationConfirmedAt && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmRotation()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Confirm rotation</span>
              </button>
            )}
          </div>
        </div>
        {finding.findingType === 'secret' && (
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {finding.rotationConfirmedAt
              ? `Secret rotation confirmed on ${new Date(finding.rotationConfirmedAt).toLocaleString()}. A complete rescan can now verify it fixed.`
              : 'Leaked secrets stay open until an Admin or Security Lead confirms rotation.'}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Main */}
        <div className="lg:col-span-8 space-y-6">
          {/* Remediation Playbook */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#111111]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                  Remediation Playbook
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Interactive checklist with who completed each step and when.
                </p>
              </div>
              {canWrite && (
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Choose playbook"
                    value={selectedPlaybookType}
                    onChange={(e) => setSelectedPlaybookType(e.target.value)}
                    className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                  >
                    <option value="exposed_secret">Exposed secret</option>
                    <option value="dependency_upgrade">Dependency upgrade</option>
                    <option value="public_storage_bucket">Public storage bucket</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartPlaybook()}
                    className="rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
                  >
                    Start playbook
                  </button>
                </div>
              )}
            </div>

            {playbookRuns.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-300 p-4 text-xs text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
                Suggested playbook: <strong>{playbookDefs[suggestedPlaybook]?.title || suggestedPlaybook}</strong>. Start it above to track rotation, patching, or lock-down steps.
              </p>
            ) : (
              playbookRuns.map((run) => {
                const doneCount = run.steps.filter((s) => s.completed).length;
                return (
                  <div
                    key={run.id}
                    className="rounded-lg border border-neutral-200 p-4 space-y-3 dark:border-neutral-800"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-neutral-950 dark:text-white">
                        {playbookDefs[run.playbookType]?.title || run.playbookType}
                      </span>
                      <span className="font-mono text-neutral-600 dark:text-neutral-400">
                        {doneCount}/{run.steps.length} complete
                      </span>
                    </div>
                    <div className="space-y-2">
                      {run.steps.map((step) => (
                        <button
                          key={step.id}
                          type="button"
                          disabled={!canWrite || busy}
                          onClick={() => void handleTogglePlaybookStep(run.id, step.id, !step.completed)}
                          className="flex w-full items-start gap-2.5 rounded-lg border border-neutral-200 p-2.5 text-left hover:bg-[#F7F7F5] disabled:cursor-default dark:border-neutral-800 dark:hover:bg-neutral-900"
                        >
                          {step.completed ? (
                            <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-neutral-950 dark:text-white" />
                          ) : (
                            <Square className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                          )}
                          <div className="min-w-0 flex-1 text-xs">
                            <p className={`font-semibold ${step.completed ? 'line-through text-neutral-500' : 'text-neutral-950 dark:text-white'}`}>
                              {step.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                              {step.detail}
                            </p>
                            {step.completed && step.completedAt && (
                              <p className="mt-1 font-mono text-[10px] text-neutral-500">
                                Completed by {step.completedByEmail} · {new Date(step.completedAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Evidence & Explainable Score */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#111111]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Evidence & Remediation Context
            </h2>
            <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
              {finding.description}
            </p>
            <div>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                Redacted Evidence (secrets masked before storage)
              </p>
              <pre className="mt-1.5 overflow-x-auto rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3.5 font-mono text-xs text-neutral-900 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200">
                {finding.redactedEvidence}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                Recommended Fix
              </p>
              <p className="mt-1 text-sm text-neutral-900 dark:text-neutral-100">{finding.remediation}</p>
              {finding.advisoryUrl && (
                <a
                  href={finding.advisoryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-2 text-neutral-900 dark:text-white"
                >
                  <span>Official Advisory</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>

          {/* Explainable Score */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-3 dark:border-neutral-800 dark:bg-[#111111]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Explainable “Fix This First” Score
              </h2>
              <span className="font-mono text-sm font-bold tabular-nums">
                {finding.priorityScore}/100 · {finding.priorityBucket}
              </span>
            </div>
            {finding.explainableFactors && finding.explainableFactors.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {finding.explainableFactors.map((fac) => (
                  <div key={fac.factor} className="rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-900 dark:text-white">{fac.factor}</span>
                      <span className="font-mono font-bold">+{fac.points}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                      {fac.explanation}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <ul className="space-y-1 text-xs text-neutral-600 dark:text-neutral-400 list-disc pl-5 pt-1">
              {reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          {/* Comments & Activity Timeline */}
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#111111]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Comments & Activity Timeline ({timeline.length})
            </h2>
            {canWrite && (
              <form onSubmit={handleAddComment} className="space-y-2">
                <textarea
                  rows={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Share remediation progress, PR link, or verification notes..."
                  className="w-full rounded-lg border border-neutral-300 bg-white p-3 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy || !commentBody.trim()}
                  className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                >
                  Post comment
                </button>
              </form>
            )}
            <div className="space-y-2.5">
              {timeline.map((ev) => (
                <div
                  key={ev.id}
                  className={`rounded-lg border p-3 text-xs ${
                    ev.kind === 'comment'
                      ? 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-900'
                      : 'border-neutral-200 bg-[#F7F7F5] dark:border-neutral-800 dark:bg-neutral-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-neutral-500">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                      {ev.actorEmail} {ev.kind === 'activity' ? `· ${ev.summary}` : ''}
                    </span>
                    <span className="font-mono text-[10px]">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {ev.kind === 'comment' && (
                    <p className="mt-1.5 text-neutral-800 dark:text-neutral-200">{ev.summary}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#111111]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">
              Ownership, SLA & Status
            </h2>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Status Flow
              </label>
              <select
                value={finding.status === 'resolved' ? 'fixed' : finding.status}
                disabled={busy || !canWrite}
                onChange={(e) => void handleStatusChange(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="fixed">Fixed</option>
                <option value="verified" disabled={!isLeadOrAdmin}>
                  Verified {isLeadOrAdmin ? '' : '(Security Lead+)'}
                </option>
                <option value="accepted_risk" disabled={!isLeadOrAdmin}>
                  Accepted risk (requires reason + expiry)
                </option>
              </select>
            </div>

            <form onSubmit={handleAssign} className="space-y-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Owner
                </label>
                <select
                  disabled={!isLeadOrAdmin}
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId!} value={m.userId!}>
                      {m.displayName ? `${m.displayName} (${m.invitedEmail})` : m.invitedEmail}
                    </option>
                  ))}
                </select>
                {suggestionLoading ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-neutral-500">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Checking CODEOWNERS and git history…</span>
                  </p>
                ) : ownerSuggestion ? (
                  <div className="mt-2 rounded-lg border border-neutral-200 bg-[#F7F7F5] p-2.5 text-[11px] dark:border-neutral-800 dark:bg-neutral-950">
                    {ownerSuggestion.suggestedMember ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-semibold text-neutral-950 dark:text-white">
                            <UserCheck className="h-3.5 w-3.5" />
                            Suggested: {ownerSuggestion.suggestedMember.displayName || ownerSuggestion.suggestedMember.email}
                          </span>
                          <span className="font-mono text-[10px] uppercase text-neutral-500">
                            {ownerSuggestion.source === 'codeowners' ? 'CODEOWNERS' : 'Git history'}
                          </span>
                        </div>
                        <p className="text-neutral-600 dark:text-neutral-400">{ownerSuggestion.reason}</p>
                        {isLeadOrAdmin && finding.assigneeUserId !== ownerSuggestion.suggestedMember.userId && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmSuggestedOwner()}
                            className="inline-flex items-center gap-1 rounded-md bg-neutral-950 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
                          >
                            <UserCheck className="h-3 w-3" />
                            <span>Confirm owner</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-neutral-600 dark:text-neutral-400">{ownerSuggestion.reason}</p>
                    )}
                  </div>
                ) : null}
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Owning Team
                </label>
                <input
                  type="text"
                  disabled={!isLeadOrAdmin}
                  value={teamInput}
                  onChange={(e) => setTeamInput(e.target.value)}
                  placeholder="e.g. Platform, Payments, Infra"
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  SLA Due Date
                </label>
                <input
                  type="date"
                  disabled={!isLeadOrAdmin}
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>
              {isLeadOrAdmin ? (
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-neutral-950 py-2 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
                >
                  Save ownership & SLA
                </button>
              ) : (
                <p className="text-[11px] text-neutral-500">
                  Security Lead or Admin role required to reassign or change SLA dates.
                </p>
              )}
            </form>

            {/* Escalation */}
            {isLeadOrAdmin && (
              <form onSubmit={handleEscalate} className="space-y-2.5 border-t border-neutral-200 pt-4 dark:border-neutral-800">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-950 dark:text-white">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Escalate to Manager
                  </span>
                  <ComingSoonBadge label="Email/Slack soon" />
                </div>
                {finding.escalatedToEmail && (
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Last escalated to <strong>{finding.escalatedToEmail}</strong>
                  </p>
                )}
                <input
                  type="email"
                  required
                  value={escalateEmail}
                  onChange={(e) => setEscalateEmail(e.target.value)}
                  placeholder="manager@company.com"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={escalateNote}
                  onChange={(e) => setEscalateNote(e.target.value)}
                  placeholder="Optional escalation note"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg border border-neutral-950 bg-white py-1.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-100 dark:border-neutral-300 dark:bg-neutral-900 dark:text-white"
                >
                  Log escalation
                </button>
              </form>
            )}

            {/* Accepted Risk */}
            {isLeadOrAdmin && (
              <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setShowAcceptForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-950 hover:underline dark:text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Accept risk (requires reason + expiry)</span>
                </button>
                {showAcceptForm && (
                  <form onSubmit={handleAcceptRisk} className="mt-3 space-y-2.5">
                    <textarea
                      required
                      minLength={10}
                      rows={3}
                      value={acceptReason}
                      onChange={(e) => setAcceptReason(e.target.value)}
                      placeholder="Document business reason and compensating controls..."
                      className="w-full rounded-lg border border-neutral-300 bg-white p-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                        Expiry date (required)
                      </label>
                      <input
                        type="date"
                        required
                        value={acceptExpires}
                        onChange={(e) => setAcceptExpires(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-lg bg-neutral-950 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
                    >
                      Approve accepted risk
                    </button>
                  </form>
                )}
              </div>
            )}

            {finding.acceptedRisks.length > 0 && (
              <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                {finding.acceptedRisks.map((ar) => (
                  <div key={ar.id} className="rounded-lg border border-amber-300 bg-amber-50/70 p-2.5 text-[11px] dark:border-amber-800 dark:bg-amber-950/30">
                    <p className="font-semibold">Approver: {ar.approvedByEmail}</p>
                    <p className="mt-0.5">{ar.reason}</p>
                    <p className="mt-0.5 font-mono text-neutral-600 dark:text-neutral-400">
                      Expires: {ar.expiresAt || 'Not set'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Ticket Stub Modal */}
      {ticketDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 p-4"
          onClick={() => setTicketDraft(null)}
        >
          <div
            role="dialog"
            aria-label="Pre-filled ticket draft"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-xl border border-neutral-300 bg-white p-6 space-y-4 dark:border-neutral-700 dark:bg-[#141414]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                    Create Ticket ({ticketDraft.provider === 'jira' ? 'Jira' : 'GitHub'})
                  </h2>
                  <ComingSoonBadge label="OAuth sync soon" />
                </div>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {ticketDraft.stubNotice}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close ticket modal"
                onClick={() => setTicketDraft(null)}
                className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateTicket('github')}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                  ticketDraft.provider === 'github'
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300'
                }`}
              >
                GitHub Issue format
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateTicket('jira')}
                className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                  ticketDraft.provider === 'jira'
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-300 text-neutral-700 dark:border-neutral-700 dark:text-neutral-300'
                }`}
              >
                Jira Issue format
              </button>
            </div>

            <div className="rounded-lg border border-neutral-200 bg-[#F7F7F5] p-3 text-xs font-mono dark:border-neutral-800 dark:bg-neutral-950">
              <p className="font-bold text-neutral-950 dark:text-white">{ticketDraft.title}</p>
              <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-[11px] text-neutral-800 dark:text-neutral-200">
                {ticketDraft.bodyMarkdown}
              </pre>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyTicket()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy ticket markdown</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
