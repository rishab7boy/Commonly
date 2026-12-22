import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  History,
  Loader2,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { DemoDataMarker, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import { exportDocumentToDocx, exportDocumentToPdf } from '../../utils/docExport';

interface AnswerEntry {
  id: number;
  category: string;
  question: string;
  answer: string;
  sourcePolicy: string;
  currentVersion: number;
  ownerEmail: string;
  reviewByDate: string | null;
  status: string;
  isSample: boolean;
  updatedAt: string;
}

interface AnswerVersion {
  id: number;
  version: number;
  answer: string;
  sourcePolicy: string;
  updatedByEmail: string;
  createdAt: string;
}

interface QuestionnaireRow {
  id: number;
  title: string;
  sourceName: string;
  createdByEmail: string;
  createdAt: string;
}

interface QuestionnaireItem {
  id: number;
  questionText: string;
  answerText: string;
  sourceEntryId: number | null;
  sourceLabel: string;
  confidence: number;
  needsHumanReview: boolean;
  status: string;
  reviewedByEmail: string;
}

type TemplateKey = 'security_policy' | 'incident_report' | 'postmortem' | 'vendor_assessment';

interface WorkspaceMetrics {
  orgName: string;
  connectedRepos: number;
  openRisks: number;
  critical: number;
  high: number;
  overdue: number;
  slaCriticalDays: number;
}

function buildTemplateBody(key: TemplateKey, m: WorkspaceMetrics, extra: { title: string; context: string }) {
  const today = new Date().toISOString().slice(0, 10);
  if (key === 'security_policy') {
    return [
      `# Information Security Policy — ${m.orgName}`,
      `Effective date: ${today} (DRAFT — review and approve before publishing)`,
      '',
      `## 1. Purpose & Scope`,
      `This policy sets baseline security rules for ${m.orgName} across ${m.connectedRepos} monitored repository/repositories and supporting systems.`,
      '',
      `## 2. Vulnerability & Risk Management`,
      `Open risks tracked in Commonly: ${m.openRisks} (${m.critical} critical, ${m.high} high, ${m.overdue} overdue).`,
      `Target SLA for critical risks: ${m.slaCriticalDays} days from detection.`,
      '',
      `## 3. Access Control & Secrets`,
      `Access uses role-based permissions (Admin, Security Lead, Engineer, Viewer). Exposed secrets must follow the Detect -> Rotate -> Revoke -> Log Check -> Close playbook.`,
      '',
      `## 4. Additional Context`,
      extra.context || 'Add organisation-specific rules, exceptions, and approver sign-off before marking final.',
    ].join('\n');
  }
  if (key === 'incident_report') {
    return [
      `# Security Incident Report — ${extra.title || 'Untitled Incident'}`,
      `Organisation: ${m.orgName} | Date: ${today} | Status: DRAFT`,
      '',
      `## Summary`,
      extra.context || 'Describe what happened, when it was detected, and which customer systems or data were affected.',
      '',
      `## Timeline`,
      `- Detected at: [YYYY-MM-DD HH:MM UTC]`,
      `- Contained at: [YYYY-MM-DD HH:MM UTC]`,
      `- Eradicated & verified at: [YYYY-MM-DD HH:MM UTC]`,
      '',
      `## Root Cause & Containment`,
      `List exact root cause, credential rotations performed, and logs reviewed.`,
      '',
      `## Current Workspace Snapshot`,
      `Open risks: ${m.openRisks} (${m.critical} critical, ${m.high} high, ${m.overdue} overdue).`,
    ].join('\n');
  }
  if (key === 'postmortem') {
    return [
      `# Blameless Postmortem — ${extra.title || 'Incident Review'}`,
      `Organisation: ${m.orgName} | Date: ${today} | DRAFT`,
      '',
      `## What Happened`,
      extra.context || 'Provide a clear, plain-English timeline without blaming individuals.',
      '',
      `## What Went Well`,
      `- Detection / escalation path`,
      `- Playbook execution`,
      '',
      `## Action Items`,
      `- [ ] Owner / Due date — preventive engineering fix`,
      `- [ ] Owner / Due date — monitoring or test gap closed`,
    ].join('\n');
  }
  return [
    `# Vendor Security Assessment — ${extra.title || 'Vendor Name'}`,
    `Assessed by: ${m.orgName} | Date: ${today} | DRAFT`,
    '',
    `## Scope of Data Shared`,
    extra.context || 'State what data types the vendor stores or processes (none, operational, personal, confidential).',
    '',
    `## Review Checklist`,
    `- Encryption in transit (TLS 1.2+) and at rest: [Verify]`,
    `- SSO / MFA / RBAC support: [Verify]`,
    `- Security incident notification SLA: [Verify]`,
    `- Independent audit report / SOC 2 / ISO 27001 status: [Verify from vendor directly]`,
    '',
    `## Decision`,
    `[ ] Approved  [ ] Approved with conditions  [ ] Rejected`,
  ].join('\n');
}

export function DocumentsHubPage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [tab, setTab] = useState<'questionnaire' | 'generator' | 'library'>('questionnaire');

  const [entries, setEntries] = useState<AnswerEntry[]>([]);
  const [questionnaires, setQuestionnaires] = useState<QuestionnaireRow[]>([]);
  const [activeQ, setActiveQ] = useState<QuestionnaireRow | null>(null);
  const [activeItems, setActiveItems] = useState<QuestionnaireItem[]>([]);
  const [metrics, setMetrics] = useState<WorkspaceMetrics>({
    orgName: activeOrg?.orgName || 'Workspace',
    connectedRepos: 0,
    openRisks: 0,
    critical: 0,
    high: 0,
    overdue: 0,
    slaCriticalDays: 7,
  });

  const [qTitle, setQTitle] = useState('Customer Security Questionnaire');
  const [qRawText, setQRawText] = useState('');
  const [busy, setBusy] = useState(false);

  // Answer Library form
  const [libCategory, setLibCategory] = useState('Encryption');
  const [libQuestion, setLibQuestion] = useState('');
  const [libAnswer, setLibAnswer] = useState('');
  const [libSource, setLibSource] = useState('');
  const [libReviewDate, setLibReviewDate] = useState('');
  const [versionsFor, setVersionsFor] = useState<{ entry: AnswerEntry; versions: AnswerVersion[] } | null>(null);

  // Document generator
  const [templateKey, setTemplateKey] = useState<TemplateKey>('security_policy');
  const [docTitle, setDocTitle] = useState('Security Policy Draft');
  const [docContext, setDocContext] = useState('');
  const [docBody, setDocBody] = useState('');

  const isLeadOrAdmin = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';
  const canWrite = activeOrg?.role !== 'viewer';

  const loadAll = useCallback(async () => {
    try {
      const [libRes, qRes, dRes] = await Promise.all([
        apiFetch('/api/security/answer-library'),
        apiFetch('/api/security/questionnaires'),
        apiFetch('/api/security/dashboard?scope=all'),
      ]);
      if (libRes.ok) {
        const j = await libRes.json();
        setEntries(j.entries ?? []);
      }
      if (qRes.ok) {
        const j = await qRes.json();
        setQuestionnaires(j.questionnaires ?? []);
      }
      if (dRes.ok) {
        const j = await dRes.json();
        setMetrics({
          orgName: j.organisation?.name || activeOrg?.orgName || 'Workspace',
          connectedRepos: j.counts?.connectedRepos ?? 0,
          openRisks: j.counts?.unresolvedCount ?? 0,
          critical: j.counts?.critical ?? 0,
          high: j.counts?.high ?? 0,
          overdue: j.counts?.overdueCount ?? 0,
          slaCriticalDays: j.slaPolicy?.critical ?? 7,
        });
      }
    } catch {
      onToast('Could not load documents hub data.', 'error');
    }
  }, [activeOrg?.orgName, apiFetch, onToast]);

  useEffect(() => {
    if (activeOrg) void loadAll();
  }, [activeOrg, loadAll]);

  useEffect(() => {
    setDocBody(buildTemplateBody(templateKey, metrics, { title: docTitle, context: docContext }));
  }, [templateKey, metrics, docTitle, docContext]);

  const handleSeedSamples = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/sample-data/seed', { method: 'POST' });
      if (!res.ok) throw new Error('Could not add sample entries.');
      onToast('Added clearly labelled Sample data entries.', 'success');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Seed failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setQTitle(file.name.replace(/\.(txt|csv|md)$/i, ''));
    setQRawText(text.slice(0, 20000));
    onToast(`Loaded ${file.name}. Review questions then click Auto-fill.`, 'info');
  };

  const handleAutoFill = async (e: FormEvent) => {
    e.preventDefault();
    if (!qRawText.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/questionnaires', {
        method: 'POST',
        body: JSON.stringify({ title: qTitle, rawText: qRawText, sourceName: 'Uploaded / Pasted' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Auto-fill failed.');
      setActiveQ(json.questionnaire);
      setActiveItems(json.items ?? []);
      setQRawText('');
      onToast('Auto-filled strictly from your approved Answer Library.', 'success');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Auto-fill failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenQuestionnaire = async (qId: number) => {
    const res = await apiFetch(`/api/security/questionnaires/${qId}`);
    if (res.ok) {
      const j = await res.json();
      setActiveQ(j.questionnaire);
      setActiveItems(j.items ?? []);
    }
  };

  const handleApproveItem = async (item: QuestionnaireItem, nextAnswer: string, approve: boolean) => {
    if (!activeQ) return;
    const res = await apiFetch(`/api/security/questionnaires/${activeQ.id}/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ answerText: nextAnswer, approve }),
    });
    if (res.ok) {
      const j = await res.json();
      setActiveItems((prev) => prev.map((it) => (it.id === item.id ? j.item : it)));
      onToast(approve ? 'Answer approved.' : 'Draft saved.', 'success');
    }
  };

  const handleAddLibraryEntry = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/answer-library', {
        method: 'POST',
        body: JSON.stringify({
          category: libCategory,
          question: libQuestion,
          answer: libAnswer,
          sourcePolicy: libSource,
          reviewByDate: libReviewDate || null,
          status: 'approved',
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not save entry.');
      setLibQuestion('');
      setLibAnswer('');
      setLibSource('');
      setLibReviewDate('');
      onToast('Approved answer added (v1).', 'success');
      await loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleShowVersions = async (entry: AnswerEntry) => {
    const res = await apiFetch(`/api/security/answer-library/${entry.id}/versions`);
    if (res.ok) {
      const j = await res.json();
      setVersionsFor({ entry, versions: j.versions ?? [] });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Documents & Questionnaire Auto-Fill
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Answer customer security questionnaires using only your approved Answer Library. Low-confidence items are flagged, never guessed.
          </p>
        </div>

        {isLeadOrAdmin && entries.length === 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSeedSamples()}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
          >
            Load Sample Answer Library
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
        {[
          { id: 'questionnaire' as const, label: 'Questionnaire Assistant', icon: Sparkles },
          { id: 'generator' as const, label: 'Document Generator (PDF/DOCX)', icon: FileText },
          { id: 'library' as const, label: `Answer Library (${entries.length})`, icon: BookOpen },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: QUESTIONNAIRE AUTO-FILL */}
      {tab === 'questionnaire' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleAutoFill}
              className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#111111]"
            >
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                New Questionnaire Run
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Paste one question per line or upload a .txt / .csv / .md list.
              </p>
              <input
                type="text"
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="Customer / vendor questionnaire name"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-[#F7F7F5] px-3 py-1.5 text-xs font-semibold cursor-pointer hover:bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-900">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload .txt / .csv / .md</span>
                <input type="file" accept=".txt,.csv,.md" className="hidden" onChange={(e) => void handleFileUpload(e)} />
              </label>
              <textarea
                rows={7}
                value={qRawText}
                onChange={(e) => setQRawText(e.target.value)}
                placeholder={'1. Is customer data encrypted in transit and at rest?\n2. Do you enforce role-based access control?\n3. What is your SOC 2 Type II report date?'}
                className="w-full rounded-lg border border-neutral-300 bg-white p-3 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy || !canWrite || !qRawText.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-neutral-950 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>Auto-fill from Answer Library</span>
              </button>
            </form>

            <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-2 dark:border-neutral-800 dark:bg-[#111111]">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Saved Runs ({questionnaires.length})
              </h3>
              {questionnaires.length === 0 ? (
                <p className="text-xs text-neutral-500">No questionnaire runs yet.</p>
              ) : (
                questionnaires.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => void handleOpenQuestionnaire(q.id)}
                    className={`block w-full rounded-lg border p-2.5 text-left text-xs ${
                      activeQ?.id === q.id
                        ? 'border-neutral-950 bg-[#F7F7F5] dark:border-white dark:bg-neutral-900'
                        : 'border-neutral-200 hover:bg-[#F7F7F5] dark:border-neutral-800 dark:hover:bg-neutral-900'
                    }`}
                  >
                    <p className="font-semibold text-neutral-950 dark:text-white">{q.title}</p>
                    <p className="text-[11px] text-neutral-500">
                      {new Date(q.createdAt).toLocaleDateString()} · {q.createdByEmail}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {!activeQ ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500 dark:border-neutral-700 dark:bg-[#111111]">
                Paste questions or open a saved run to review matched answers, confidence levels, and sources.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-neutral-950 dark:text-white">{activeQ.title}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const md = activeItems
                        .map(
                          (it, idx) =>
                            `## Q${idx + 1}: ${it.questionText}\nStatus: ${it.needsHumanReview ? 'NEEDS HUMAN REVIEW' : 'Approved match'} (${it.confidence}% confidence)\nSource: ${it.sourceLabel || 'None'}\n\n${it.answerText || '[Blank — needs human answer]'}\n`
                        )
                        .join('\n');
                      void exportDocumentToDocx(activeQ.title, 'Draft responses — review before sending', md, activeQ.title);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export DOCX</span>
                  </button>
                </div>

                {activeItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2.5 dark:border-neutral-800 dark:bg-[#111111]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-neutral-950 dark:text-white">
                        {item.questionText}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-semibold text-neutral-600 dark:text-neutral-400">
                          {item.confidence}% match
                        </span>
                        <StatusTag status={item.needsHumanReview ? 'needs_review' : item.status} />
                      </div>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      Source: <strong>{item.sourceLabel || 'No approved source found — never guessed'}</strong>
                    </p>
                    <textarea
                      rows={3}
                      defaultValue={item.answerText}
                      placeholder="Blank because confidence was low. Enter a verified human answer..."
                      onBlur={(e) => {
                        if (canWrite && e.target.value !== item.answerText) {
                          void handleApproveItem(item, e.target.value, false);
                        }
                      }}
                      className="w-full rounded-lg border border-neutral-300 bg-[#F7F7F5] p-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                    />
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => void handleApproveItem(item, item.answerText, true)}
                        disabled={!item.answerText.trim()}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-950 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-950 disabled:opacity-40 dark:border-neutral-400 dark:bg-neutral-900 dark:text-white"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Mark human-approved</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DOCUMENT GENERATOR */}
      {tab === 'generator' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-neutral-800 dark:bg-[#111111]">
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">Template & Data</h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Auto-populated from your live workspace metrics ({metrics.openRisks} open risks, {metrics.connectedRepos} repos). Always review drafts before publishing.
            </p>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">Template</label>
              <select
                value={templateKey}
                onChange={(e) => {
                  const k = e.target.value as TemplateKey;
                  setTemplateKey(k);
                  const names: Record<TemplateKey, string> = {
                    security_policy: 'Information Security Policy',
                    incident_report: 'Security Incident Report',
                    postmortem: 'Incident Postmortem',
                    vendor_assessment: 'Vendor Security Assessment',
                  };
                  setDocTitle(names[k]);
                }}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="security_policy">Security policy</option>
                <option value="incident_report">Incident report</option>
                <option value="postmortem">Postmortem</option>
                <option value="vendor_assessment">Vendor assessment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">Document Title</label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">Specific Context</label>
              <textarea
                rows={4}
                value={docContext}
                onChange={(e) => setDocContext(e.target.value)}
                placeholder="Add incident details, vendor name, or policy exceptions..."
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white p-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportDocumentToPdf(
                    docTitle,
                    `${metrics.orgName} — Draft document (human review required)`,
                    docBody,
                    docTitle
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-neutral-950 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportDocumentToDocx(
                    docTitle,
                    `${metrics.orgName} — Draft document (human review required)`,
                    docBody,
                    docTitle
                  )
                }
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-950 bg-white py-2 text-xs font-semibold text-neutral-950 dark:border-neutral-300 dark:bg-neutral-900 dark:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export DOCX</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl border border-neutral-200 bg-white p-5 space-y-2 dark:border-neutral-800 dark:bg-[#111111]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">Editable Draft</h2>
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-900">
                Draft — review before sending
              </span>
            </div>
            <textarea
              rows={18}
              value={docBody}
              onChange={(e) => setDocBody(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-[#F7F7F5] p-4 font-mono text-xs leading-relaxed dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
            />
          </div>
        </div>
      )}

      {/* TAB 3: VERSIONED ANSWER LIBRARY */}
      {tab === 'library' && (
        <div className="space-y-6">
          {isLeadOrAdmin && (
            <form
              onSubmit={handleAddLibraryEntry}
              className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#111111]"
            >
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">
                Add Approved Answer
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={libCategory}
                  onChange={(e) => setLibCategory(e.target.value)}
                  placeholder="Category (e.g. Encryption)"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={libSource}
                  onChange={(e) => setLibSource(e.target.value)}
                  placeholder="Source policy name"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                <input
                  type="date"
                  aria-label="Review-by date"
                  value={libReviewDate}
                  onChange={(e) => setLibReviewDate(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
              </div>
              <input
                type="text"
                required
                value={libQuestion}
                onChange={(e) => setLibQuestion(e.target.value)}
                placeholder="Canonical security question"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <textarea
                rows={3}
                required
                value={libAnswer}
                onChange={(e) => setLibAnswer(e.target.value)}
                placeholder="Approved factual answer..."
                className="w-full rounded-lg border border-neutral-300 bg-white p-3 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add to library</span>
              </button>
            </form>
          )}

          <div className="space-y-3">
            {entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500 dark:border-neutral-700 dark:bg-[#111111]">
                Your Answer Library is empty. Add your approved security answers or load Sample data to test auto-fill.
              </div>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2 dark:border-neutral-800 dark:bg-[#111111]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold dark:bg-neutral-800">
                        {entry.category}
                      </span>
                      <span className="font-mono text-[11px] text-neutral-500">v{entry.currentVersion}</span>
                      <StatusTag status={entry.status} />
                      <DemoDataMarker isDemo={entry.isSample} />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleShowVersions(entry)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 text-neutral-700 dark:text-neutral-300"
                    >
                      <History className="h-3 w-3" />
                      <span>Version history</span>
                    </button>
                  </div>
                  <p className="text-sm font-bold text-neutral-950 dark:text-white">{entry.question}</p>
                  <p className="text-xs text-neutral-700 dark:text-neutral-300">{entry.answer}</p>
                  <p className="text-[11px] text-neutral-500">
                    Source: {entry.sourcePolicy || 'Unlinked'} · Owner: {entry.ownerEmail} · Review by:{' '}
                    {entry.reviewByDate || 'Not set'}
                  </p>
                </div>
              ))
            )}
          </div>

          {versionsFor && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 p-4"
              onClick={() => setVersionsFor(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-xl border border-neutral-300 bg-white p-6 space-y-3 dark:border-neutral-700 dark:bg-[#141414]"
              >
                <h3 className="text-base font-bold text-neutral-950 dark:text-white">
                  Version History — {versionsFor.entry.category}
                </h3>
                <div className="max-h-80 overflow-y-auto space-y-2">
                  {versionsFor.versions.map((v) => (
                    <div key={v.id} className="rounded-lg border border-neutral-200 p-3 text-xs dark:border-neutral-800">
                      <p className="font-mono font-bold">v{v.version} · {new Date(v.createdAt).toLocaleString()}</p>
                      <p className="mt-1 text-neutral-700 dark:text-neutral-300">{v.answer}</p>
                      <p className="mt-1 text-[11px] text-neutral-500">By {v.updatedByEmail}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setVersionsFor(null)}
                  className="rounded-lg bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
