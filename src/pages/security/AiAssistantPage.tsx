import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useSecurityAuth } from '../../contexts/SecurityAuthContext';
import type { AppRoute } from '../../types/commonly';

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

interface ExecutedAction {
  tool: string;
  label: string;
  status: 'ok' | 'error';
  summary: string;
}

interface SuggestedAction {
  label: string;
  route: AppRoute;
  tab?: string;
}

type ClientAction =
  | { type: 'navigate'; route: string; tab?: string; label?: string }
  | { type: 'set_theme'; theme: 'light' | 'dark' };

interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  executedActions?: ExecutedAction[];
  suggestedActions?: SuggestedAction[];
}

const AGENT_STARTER_PROMPTS = [
  'Show my workspace overview',
  'List my GitHub repositories',
  'List critical and high open findings',
  'Generate an executive security report',
  'Check compliance controls and tasks',
  'Open the Risk Inbox',
  'Switch to dark mode',
  'Clear sample data',
];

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
  onNavigate,
  onSetTheme,
}: {
  initialFindingId?: number;
  onToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onNavigate?: (route: AppRoute, tab?: string) => void;
  onSetTheme?: (theme: 'light' | 'dark') => void;
}) {
  const { apiFetch, activeOrg, capabilities, githubAccessToken, githubUserId } = useSecurityAuth();
  const [mode, setMode] = useState<'agent' | 'deep-dive'>(
    initialFindingId ? 'deep-dive' : 'agent'
  );

  // Agent Mode state
  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [agentInput, setAgentInput] = useState('');
  const [agentSending, setAgentSending] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Finding Deep-Dive state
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
    if (initialFindingId) {
      setSelectedFindingId(String(initialFindingId));
      setMode('deep-dive');
    }
  }, [initialFindingId]);

  useEffect(() => {
    if (mode === 'agent') {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, agentSending, mode]);

  const executeClientActions = (clientActions: unknown) => {
    if (!Array.isArray(clientActions)) return;
    for (const raw of clientActions) {
      if (!raw || typeof raw !== 'object') continue;
      const act = raw as Partial<ClientAction>;
      if (act.type === 'navigate' && typeof act.route === 'string') {
        onNavigate?.(act.route as AppRoute, typeof act.tab === 'string' ? act.tab : undefined);
        onToast(`Opened ${act.label || act.route}`, 'info');
      } else if (act.type === 'set_theme' && (act.theme === 'light' || act.theme === 'dark')) {
        onSetTheme?.(act.theme);
        onToast(`Switched to ${act.theme} mode`, 'info');
      }
    }
  };

  const sendAgentMessage = async (rawText: string, appendUser = true) => {
    const text = rawText.trim();
    if (!text || agentSending) return;

    setAgentError(null);
    setLastFailedPrompt(null);

    const nextMessages: AgentChatMessage[] = appendUser
      ? [...messages, { id: `u_${Date.now()}`, role: 'user', text }]
      : messages;

    if (appendUser) {
      setMessages(nextMessages);
      setAgentInput('');
    }

    setAgentSending(true);
    try {
      const res = await apiFetch('/api/security/assistant/agent', {
        method: 'POST',
        body: JSON.stringify({
          currentRoute: '/security/assistant',
          messages: nextMessages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
          ...(githubAccessToken ? { githubToken: githubAccessToken } : {}),
          ...(githubUserId ? { githubUserId } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Commonly AI agent could not respond.');
      }

      const executedActions: ExecutedAction[] = Array.isArray(json.executedActions)
        ? json.executedActions.filter(
            (a: unknown): a is ExecutedAction =>
              Boolean(
                a &&
                  typeof a === 'object' &&
                  'tool' in a &&
                  'label' in a &&
                  'status' in a &&
                  'summary' in a
              )
          )
        : [];

      const suggestedActions: SuggestedAction[] = Array.isArray(json.suggestedActions)
        ? json.suggestedActions.filter(
            (a: unknown): a is SuggestedAction =>
              Boolean(a && typeof a === 'object' && 'label' in a && 'route' in a)
          )
        : [];

      executeClientActions(json.clientActions);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: String(json.reply || ''),
          executedActions,
          suggestedActions,
        },
      ]);

      // Refresh findings list in case the agent updated statuses or cleared sample data
      if (executedActions.some((a) => a.status === 'ok')) {
        void loadFindings();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Agent request failed.';
      setAgentError(msg);
      setLastFailedPrompt(text);
    } finally {
      setAgentSending(false);
    }
  };

  const handleAgentSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendAgentMessage(agentInput);
  };

  const handleAgentKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendAgentMessage(agentInput);
    }
  };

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
              json.groundedOnFinding.isDemo ? ' (SAMPLE)' : ''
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Commonly AI
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Execute real workspace actions with Agent Mode, or run a structured 7-part deep-dive on any scanner finding.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Commonly AI mode"
          className="inline-flex rounded-xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-neutral-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'agent'}
            onClick={() => setMode('agent')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'agent'
                ? 'bg-white text-neutral-950 shadow-sm dark:bg-[#0F172A] dark:text-white'
                : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Agent Mode</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'deep-dive'}
            onClick={() => setMode('deep-dive')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'deep-dive'
                ? 'bg-white text-neutral-950 shadow-sm dark:bg-[#0F172A] dark:text-white'
                : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Finding Deep-Dive</span>
          </button>
        </div>
      </div>

      {capabilities && !capabilities.aiConfigured && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <strong>AI provider not configured:</strong> Set <code className="font-mono">GEMINI_API_KEY</code> in your server environment secrets to enable live Commonly AI responses and actions.
        </div>
      )}

      {mode === 'agent' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Quick Actions Sidebar */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#0F172A]">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Quick Actions
                </p>
                <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                  Click any command to run it live using your workspace role permissions.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                {AGENT_STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={agentSending}
                    onClick={() => void sendAgentMessage(prompt)}
                    className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-50 dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-200 dark:hover:border-neutral-600 dark:hover:bg-[#111827]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-[11px] leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-400">
              <p className="font-semibold text-neutral-900 dark:text-white">
                What Commonly AI can do
              </p>
              <ul className="mt-2 space-y-1 list-disc pl-4">
                <li>Navigate any page or toggle light/dark mode</li>
                <li>List your real GitHub repos and trigger live OSV & secret scans</li>
                <li>Query workspace KPIs, findings, and compliance tasks</li>
                <li>Update finding statuses, assign owners, and add risk comments</li>
                <li>Generate saved reports and clear sample data (role permitting)</li>
              </ul>
            </div>
          </div>

          {/* Interactive Agent Chat */}
          <div className="lg:col-span-8">
            <div className="flex h-[min(620px,72vh)] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0F172A]">
              <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3 dark:border-neutral-800">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-neutral-950 dark:text-white">
                      Workspace Agent
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Executes real actions according to your role
                    </p>
                  </div>
                </div>

                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setAgentError(null);
                      setLastFailedPrompt(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>New chat</span>
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <Bot className="h-10 w-10 text-neutral-400" aria-hidden="true" />
                    <p className="mt-3 text-sm font-semibold text-neutral-900 dark:text-white">
                      Ready to act across your workspace
                    </p>
                    <p className="mt-1 max-w-md text-xs text-neutral-500 dark:text-neutral-400">
                      Try asking to connect and scan a public GitHub repo (for example, &ldquo;Connect and scan sindresorhus/is&rdquo;), update a finding status, generate a report, or open any page.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {msg.executedActions && msg.executedActions.length > 0 && (
                        <div className="mb-2 flex w-full max-w-[90%] flex-col gap-1.5">
                          {msg.executedActions.map((act, idx) => (
                            <div
                              key={`${act.tool}-${idx}`}
                              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                                act.status === 'ok'
                                  ? 'border-neutral-200 bg-neutral-50 text-neutral-800 dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-200'
                                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
                              }`}
                            >
                              {act.status === 'ok' ? (
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <AlertCircle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <span className="font-semibold text-neutral-950 dark:text-white">
                                  {act.label}
                                </span>
                                {act.summary && (
                                  <span className="text-neutral-600 dark:text-neutral-400">
                                    {' '}
                                    — {act.summary}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div
                        className={`max-w-[90%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                            : 'border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-100'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {msg.suggestedActions.map((act) => (
                            <button
                              key={`${act.route}-${act.tab ?? ''}-${act.label}`}
                              type="button"
                              onClick={() => onNavigate?.(act.route, act.tab)}
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-900 transition-colors hover:border-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-100 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
                            >
                              <span>{act.label}</span>
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}

                {agentSending && (
                  <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                    <Loader2 className="h-4 w-4 animate-spin text-neutral-950 dark:text-white" />
                    <span>Running actions...</span>
                  </div>
                )}

                {agentError && (
                  <div
                    role="alert"
                    className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <div className="flex items-start gap-2">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{agentError}</p>
                    </div>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendAgentMessage(lastFailedPrompt, false)}
                        className="shrink-0 rounded-lg bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                )}

                <div ref={endRef} />
              </div>

              <form
                onSubmit={handleAgentSubmit}
                className="border-t border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#090D16]"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={agentInput}
                    onChange={(e) => setAgentInput(e.target.value)}
                    onKeyDown={handleAgentKeyDown}
                    placeholder="Ask Commonly AI to inspect, scan, update, generate, or navigate..."
                    aria-label="Command for Commonly AI"
                    className="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-500 focus:border-[#2563EB] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-[#60A5FA]"
                  />
                  <button
                    type="submit"
                    disabled={agentSending || !agentInput.trim()}
                    aria-label="Send command"
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-neutral-950 text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-40 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Controls & Prompts */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleFormSubmit}
              className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]"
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
                <span>{asking ? 'Analysing Finding...' : 'Ask Commonly AI'}</span>
              </button>
            </form>

            <div className="space-y-2.5 rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#0F172A]">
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
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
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
              <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0F172A]">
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
                    <p className="mt-1.5 break-words font-mono text-xs text-neutral-800 dark:text-neutral-200">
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
                  <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-xs text-neutral-700 dark:text-neutral-300">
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
                    <ul className="mt-1.5 space-y-1 break-all text-xs text-[#1D4ED8] dark:text-[#60A5FA]">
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
      )}
    </div>
  );
}
