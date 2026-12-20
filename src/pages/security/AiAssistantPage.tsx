import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bot, Loader2, Send, ShieldAlert } from 'lucide-react';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';

interface FindingOption {
  id: number;
  findingCode: string;
  title: string;
  severity: string;
  repoFullName: string;
  isDemo: boolean;
}

interface AssistantAnswer {
  simpleExplanation: string;
  technicalExplanation: string;
  potentialImpact: string;
  affectedComponent: string;
  recommendedFix: string;
  verificationSteps: string[];
  references: string[];
  providerModel: string;
}

const EXAMPLE_QUESTIONS = [
  'Why is this vulnerability dangerous?',
  'How do I fix this issue?',
  'Which dependency version should I use?',
  'What happens if I ignore this vulnerability?',
  'Which repositories contain similar issues?',
  'Explain this CVE in simple English.',
  'Generate a remediation checklist.',
  'How do I verify that this issue is fixed?',
];

export function AiAssistantPage({
  initialFindingId,
  onToast,
}: {
  initialFindingId?: number;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { apiFetch, activeOrg, capabilities } = useSecurityAuth();
  const [findings, setFindings] = useState<FindingOption[]>([]);
  const [selectedFindingId, setSelectedFindingId] = useState<string>(
    initialFindingId ? String(initialFindingId) : ''
  );
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [groundedLabel, setGroundedLabel] = useState<string | null>(null);

  const loadFindings = useCallback(async () => {
    const res = await apiFetch('/api/security/findings?pageSize=50');
    const json = await res.json();
    if (res.ok) {
      setFindings(json.items ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (activeOrg) void loadFindings();
  }, [activeOrg, loadFindings]);

  useEffect(() => {
    if (initialFindingId) setSelectedFindingId(String(initialFindingId));
  }, [initialFindingId]);

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setAsking(true);
    setError(null);
    try {
      const res = await apiFetch('/api/security/assistant', {
        method: 'POST',
        body: JSON.stringify({
          question: trimmed,
          findingId: selectedFindingId ? Number(selectedFindingId) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'AI Assistant could not respond.');
      }
      setAnswer(json.response);
      setGroundedLabel(
        json.groundedOnFinding
          ? `${json.groundedOnFinding.findingCode}: ${json.groundedOnFinding.title}${
              json.groundedOnFinding.isDemo ? ' (DEMO)' : ''
            }`
          : 'Organisation-wide security summary'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant request failed.';
      setError(msg);
      onToast(msg, 'error');
    } finally {
      setAsking(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
          AI Security Assistant
        </h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Grounded strictly on redacted scanner findings in your workspace. Never fabricates CVEs or marks fixes verified without a rescan.
        </p>
      </div>

      {capabilities && !capabilities.aiConfigured && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <strong>AI provider not configured:</strong> Set <code className="font-mono">GEMINI_API_KEY</code> in your server environment secrets to enable live AI Security Assistant analysis.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Controls & Prompts */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleFormSubmit}
            className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4 dark:border-neutral-800 dark:bg-[#0F172A]"
          >
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Select security finding context (optional)
              </label>
              <select
                value={selectedFindingId}
                onChange={(e) => setSelectedFindingId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              >
                <option value="">Organisation overview (top workspace findings)</option>
                {findings.map((f) => (
                  <option key={f.id} value={f.id}>
                    [{f.severity.toUpperCase()}] {f.findingCode} · {f.title.slice(0, 48)} ({f.repoFullName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Ask about this issue or remediation
              </label>
              <textarea
                rows={4}
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask why a finding is dangerous, how to patch safely, which repositories share it, or how to verify after fixing..."
                className="mt-1 w-full rounded-xl border border-neutral-300 bg-white p-3 text-xs text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
            >
              {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{asking ? 'Analysing Finding...' : 'Ask Security Assistant'}</span>
            </button>
          </form>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-2.5 dark:border-neutral-800 dark:bg-[#0F172A]">
            <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              Quick Security Questions
            </p>
            <div className="flex flex-col gap-1.5">
              {EXAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={asking}
                  onClick={() => {
                    setQuestion(q);
                    void submitQuestion(q);
                  }}
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-left text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-900"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Structured 7-part Response */}
        <div className="lg:col-span-7">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200 flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}

          {!answer && !error && (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-800 dark:bg-[#0F172A]">
              <Bot className="h-10 w-10 text-neutral-400" />
              <p className="mt-3 text-sm font-semibold text-neutral-900 dark:text-white">
                Select a finding or ask a question
              </p>
              <p className="mt-1 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
                Responses include a simple explanation, technical explanation, potential impact, affected component, recommended fix, verification steps, and advisory references.
              </p>
            </div>
          )}

          {answer && (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5 dark:border-neutral-800 dark:bg-[#0F172A]">
              <div className="border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Context: {groundedLabel} · Model: {answer.providerModel}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  1. Simple Explanation
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                  {answer.simpleExplanation}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  2. Technical Explanation
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                  {answer.technicalExplanation}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    3. Potential Impact
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {answer.potentialImpact}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    4. Affected Component
                  </h3>
                  <p className="mt-1.5 font-mono text-xs text-neutral-800 dark:text-neutral-200 break-words">
                    {answer.affectedComponent}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  5. Recommended Fix
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-neutral-900 dark:text-neutral-100">
                  {answer.recommendedFix}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  6. Verification Steps
                </h3>
                <ol className="mt-1.5 list-decimal pl-5 space-y-1 text-xs text-neutral-700 dark:text-neutral-300">
                  {answer.verificationSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>

              {answer.references.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    7. Trusted Advisories & References
                  </h3>
                  <ul className="mt-1.5 space-y-1 text-xs text-[#1D4ED8] dark:text-[#60A5FA] break-all">
                    {answer.references.map((ref, i) => (
                      <li key={i}>{ref}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
