import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckSquare,
  ClipboardCheck,
  ExternalLink,
  Paperclip,
  Plus,
  Square,
} from 'lucide-react';
import { DemoDataMarker, StatusTag } from '../../components/security/SecurityIndicators';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';

interface EvidenceItem {
  id: number;
  evidenceType: string;
  title: string;
  contentOrUrl: string;
  addedByEmail: string;
  createdAt: string;
}

interface ControlItem {
  id: number;
  framework: string;
  controlCode: string;
  title: string;
  description: string;
  ownerEmail: string;
  status: string;
  nextReviewDate: string | null;
  isSample: boolean;
  evidence: EvidenceItem[];
}

interface TaskStep {
  id: string;
  label: string;
  done: boolean;
}

interface RecurringTaskItem {
  id: number;
  taskType: string;
  title: string;
  cadence: string;
  ownerEmail: string;
  status: string;
  dueDate: string | null;
  lastCompletedAt: string | null;
  isSample: boolean;
  checklist: TaskStep[];
}

export function CompliancePage({
  onToast,
}: {
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg } = useSecurityAuth();
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [tasks, setTasks] = useState<RecurringTaskItem[]>([]);
  const [disclaimer, setDisclaimer] = useState(
    'This tracker helps you prepare for SOC 2 and ISO 27001-style reviews. It does not certify or claim compliance.'
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [framework, setFramework] = useState<'SOC 2' | 'ISO 27001'>('SOC 2');
  const [controlCode, setControlCode] = useState('');
  const [controlTitle, setControlTitle] = useState('');
  const [controlDesc, setControlDesc] = useState('');
  const [nextReviewDate, setNextReviewDate] = useState('');

  const [evidenceControlId, setEvidenceControlId] = useState<number | null>(null);
  const [evidenceType, setEvidenceType] = useState<'link' | 'document' | 'screenshot_note'>('link');
  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceContent, setEvidenceContent] = useState('');

  const [taskType, setTaskType] = useState<'access_review' | 'offboarding' | 'backup_test'>('access_review');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const isLeadOrAdmin = activeOrg?.role === 'admin' || activeOrg?.role === 'security_lead';
  const canWrite = activeOrg?.role !== 'viewer';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, tRes] = await Promise.all([
        apiFetch('/api/security/compliance/controls'),
        apiFetch('/api/security/recurring-tasks'),
      ]);
      if (cRes.ok) {
        const j = await cRes.json();
        setControls(j.controls ?? []);
        if (j.disclaimer) setDisclaimer(j.disclaimer);
      }
      if (tRes.ok) {
        const j = await tRes.json();
        setTasks(j.tasks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void load();
  }, [activeOrg, load]);

  const handleSeedSamples = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/sample-data/seed', { method: 'POST' });
      if (!res.ok) throw new Error('Could not seed sample controls.');
      onToast('Loaded clearly labelled Sample data.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Seed failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddControl = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/compliance/controls', {
        method: 'POST',
        body: JSON.stringify({
          framework,
          controlCode,
          title: controlTitle,
          description: controlDesc,
          nextReviewDate: nextReviewDate || null,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not add control.');
      setControlCode('');
      setControlTitle('');
      setControlDesc('');
      onToast('Control added to readiness tracker.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error adding control.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddEvidence = async (e: FormEvent) => {
    e.preventDefault();
    if (!evidenceControlId) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/security/compliance/controls/${evidenceControlId}/evidence`, {
        method: 'POST',
        body: JSON.stringify({
          evidenceType,
          title: evidenceTitle,
          contentOrUrl: evidenceContent,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not attach evidence.');
      setEvidenceControlId(null);
      setEvidenceTitle('');
      setEvidenceContent('');
      onToast('Evidence attached.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Evidence error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch('/api/security/recurring-tasks', {
        method: 'POST',
        body: JSON.stringify({
          taskType,
          title: taskTitle,
          cadence: taskType === 'offboarding' ? 'on_event' : 'quarterly',
          dueDate: taskDue || null,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Could not create task.');
      setTaskTitle('');
      setTaskDue('');
      onToast('Recurring task created.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Task error.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTaskStep = async (task: RecurringTaskItem, stepId: string) => {
    const nextChecklist = task.checklist.map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
    const res = await apiFetch(`/api/security/recurring-tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ checklist: nextChecklist }),
    });
    if (res.ok) {
      const j = await res.json();
      setTasks((prev) => prev.map((t) => (t.id === task.id ? j.task : t)));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Compliance Prep & Recurring Tasks
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{disclaimer}</p>
        </div>
        {isLeadOrAdmin && controls.length === 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSeedSamples()}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          >
            Load Sample Controls & Tasks
          </button>
        )}
      </div>

      {/* Controls Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4" />
          <h2 className="text-base font-bold text-neutral-950 dark:text-white">
            Control Evidence Tracker ({controls.length})
          </h2>
        </div>

        {isLeadOrAdmin && (
          <form
            onSubmit={handleAddControl}
            className="rounded-xl border border-neutral-200 bg-white p-4 grid gap-3 sm:grid-cols-6 dark:border-neutral-800 dark:bg-[#111111]"
          >
            <select
              value={framework}
              onChange={(e) => setFramework(e.target.value as 'SOC 2' | 'ISO 27001')}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            >
              <option value="SOC 2">SOC 2-style</option>
              <option value="ISO 27001">ISO 27001-style</option>
            </select>
            <input
              type="text"
              required
              value={controlCode}
              onChange={(e) => setControlCode(e.target.value)}
              placeholder="Code (e.g. CC6.1)"
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <input
              type="text"
              required
              value={controlTitle}
              onChange={(e) => setControlTitle(e.target.value)}
              placeholder="Control title"
              className="sm:col-span-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <input
              type="date"
              aria-label="Next review date"
              value={nextReviewDate}
              onChange={(e) => setNextReviewDate(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        )}

        {loading ? (
          <div className="h-32 rounded-xl bg-neutral-200 animate-pulse dark:bg-neutral-800" />
        ) : controls.length === 0 ? (
          <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-xs text-neutral-500 dark:border-neutral-700 dark:bg-[#111111]">
            No controls added yet. Add controls to organize evidence ahead of your next audit.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {controls.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#111111]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-neutral-950 dark:text-white">
                      {c.framework} · {c.controlCode}
                    </span>
                    <DemoDataMarker isDemo={c.isSample} />
                  </div>
                  <StatusTag status={c.status} />
                </div>
                <div>
                  <p className="text-sm font-bold text-neutral-950 dark:text-white">{c.title}</p>
                  {c.description && (
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">{c.description}</p>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500">
                  Owner: {c.ownerEmail} · Next review: {c.nextReviewDate || 'Not set'}
                </p>

                <div className="space-y-1.5 border-t border-neutral-200 pt-2.5 dark:border-neutral-800">
                  <p className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                    Evidence ({c.evidence.length})
                  </p>
                  {c.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-2 rounded-lg bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] dark:bg-neutral-900"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold">{ev.title}</span>{' '}
                        <span className="text-neutral-500">({ev.evidenceType.replace('_', ' ')})</span>
                        <p className="truncate text-neutral-600 dark:text-neutral-400">
                          {ev.evidenceType === 'link' ? (
                            <a href={ev.contentOrUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                              {ev.contentOrUrl} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            ev.contentOrUrl
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => setEvidenceControlId(evidenceControlId === c.id ? null : c.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 text-neutral-800 dark:text-neutral-200"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span>Attach evidence</span>
                    </button>
                  )}
                  {evidenceControlId === c.id && (
                    <form onSubmit={handleAddEvidence} className="mt-2 space-y-2 rounded-lg border border-neutral-300 p-2.5 dark:border-neutral-700">
                      <select
                        value={evidenceType}
                        onChange={(e) => setEvidenceType(e.target.value as 'link' | 'document' | 'screenshot_note')}
                        className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      >
                        <option value="link">Link (https://...)</option>
                        <option value="document">Document reference</option>
                        <option value="screenshot_note">Screenshot note</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={evidenceTitle}
                        onChange={(e) => setEvidenceTitle(e.target.value)}
                        placeholder="Evidence title"
                        className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <input
                        type="text"
                        required
                        value={evidenceContent}
                        onChange={(e) => setEvidenceContent(e.target.value)}
                        placeholder={evidenceType === 'link' ? 'https://...' : 'Describe file or screenshot...'}
                        className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded bg-neutral-950 px-3 py-1 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
                      >
                        Save evidence
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recurring Tasks */}
      <div className="space-y-4 border-t border-neutral-200 pt-6 dark:border-neutral-800">
        <h2 className="text-base font-bold text-neutral-950 dark:text-white">
          Recurring Security Tasks ({tasks.length})
        </h2>

        {isLeadOrAdmin && (
          <form
            onSubmit={handleAddTask}
            className="rounded-xl border border-neutral-200 bg-white p-4 grid gap-3 sm:grid-cols-5 dark:border-neutral-800 dark:bg-[#111111]"
          >
            <select
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as 'access_review' | 'offboarding' | 'backup_test')}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            >
              <option value="access_review">Quarterly access review</option>
              <option value="offboarding">Offboarding checklist</option>
              <option value="backup_test">Backup restore test</option>
            </select>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="e.g. Q2 Access Review"
              className="sm:col-span-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <input
              type="date"
              aria-label="Task due date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-neutral-950 px-3 py-2 text-xs font-semibold text-white dark:bg-white dark:text-neutral-950"
            >
              Create task
            </button>
          </form>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#111111]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-neutral-950 dark:text-white">{task.title}</p>
                  <DemoDataMarker isDemo={task.isSample} />
                </div>
                <StatusTag status={task.status} />
              </div>
              <p className="text-[11px] text-neutral-500">
                Cadence: {task.cadence.replace('_', ' ')} · Owner: {task.ownerEmail} · Due: {task.dueDate || 'Not set'}
              </p>
              <div className="space-y-1.5">
                {task.checklist.map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => void handleToggleTaskStep(task, step.id)}
                    className="flex w-full items-center gap-2 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-left text-xs hover:bg-[#F7F7F5] dark:border-neutral-800 dark:hover:bg-neutral-900"
                  >
                    {step.done ? (
                      <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Square className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                    )}
                    <span className={step.done ? 'line-through text-neutral-500' : ''}>{step.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
