import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Loader2,
  Maximize2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useSecurityAuth } from '../contexts/SecurityAuthContext';
import { getApiUrl } from '../lib/apiBase';
import type { AppRoute } from '../types/commonly';

interface SuggestedAction {
  label: string;
  route: AppRoute;
  tab?: string;
}

interface ExecutedAction {
  tool: string;
  label: string;
  status: 'ok' | 'error';
  summary: string;
}

type ClientAction =
  | { type: 'navigate'; route: string; tab?: string; label?: string }
  | { type: 'set_theme'; theme: 'light' | 'dark' };

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: SuggestedAction[];
  executedActions?: ExecutedAction[];
}

interface AiAssistantWidgetProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, tab?: string) => void;
  onSetTheme?: (theme: 'light' | 'dark') => void;
  onToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const SIGNED_IN_STARTERS = [
  'Show my workspace overview',
  'List my GitHub repositories',
  'Open Risk Inbox',
  'Switch to dark mode',
];

const PUBLIC_STARTERS = [
  'Which tool should I use?',
  'Help me draft a client proposal',
  'I am getting a sign-in domain error',
  'How do live GitHub scans work?',
];

export function AiAssistantWidget({
  currentRoute,
  onNavigate,
  onSetTheme,
  onToast,
}: AiAssistantWidgetProps) {
  const { apiFetch, activeOrg, githubAccessToken, githubUserId, capabilities } = useSecurityAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const isAgentMode = Boolean(activeOrg);
  const starterPrompts = isAgentMode ? SIGNED_IN_STARTERS : PUBLIC_STARTERS;

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, sending, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const executeClientActions = (clientActions: unknown) => {
    if (!Array.isArray(clientActions)) return;
    for (const raw of clientActions) {
      if (!raw || typeof raw !== 'object') continue;
      const act = raw as Partial<ClientAction>;
      if (act.type === 'navigate' && typeof act.route === 'string') {
        onNavigate(act.route as AppRoute, typeof act.tab === 'string' ? act.tab : undefined);
        if (onToast) {
          onToast(`Opened ${act.label || act.route}`, 'info');
        }
      } else if (act.type === 'set_theme' && (act.theme === 'light' || act.theme === 'dark')) {
        onSetTheme?.(act.theme);
        if (onToast) {
          onToast(`Switched to ${act.theme} mode`, 'info');
        }
      }
    }
  };

  const sendMessage = async (rawText: string, appendUser = true) => {
    const text = rawText.trim();
    if (!text || sending) return;

    setError(null);
    setLastFailedPrompt(null);

    const nextMessages: ChatMessage[] = appendUser
      ? [...messages, { id: `u_${Date.now()}`, role: 'user', text }]
      : messages;

    if (appendUser) {
      setMessages(nextMessages);
      setInput('');
    }

    setSending(true);
    try {
      const payload = {
        currentRoute,
        messages: nextMessages.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        ...(isAgentMode && githubAccessToken ? { githubToken: githubAccessToken } : {}),
        ...(isAgentMode && githubUserId ? { githubUserId } : {}),
      };

      const res = isAgentMode
        ? await apiFetch('/api/security/assistant/agent', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
        : await fetch(getApiUrl('/api/assistant/chat'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              currentRoute,
              messages: payload.messages,
            }),
          });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Could not reach Commonly AI right now.');
      }

      const actions: SuggestedAction[] = Array.isArray(json.suggestedActions)
        ? json.suggestedActions.filter(
            (a: unknown): a is SuggestedAction =>
              Boolean(a && typeof a === 'object' && 'label' in a && 'route' in a)
          )
        : [];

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

      executeClientActions(json.clientActions);

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: String(json.reply || ''),
          actions,
          executedActions,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please retry.');
      setLastFailedPrompt(text);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
      {open ? (
        <section
          role="dialog"
          aria-label="Commonly AI Assistant"
          className="animate-fade-up flex h-[min(560px,82vh)] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-xl dark:border-neutral-800 dark:bg-[#0B0F19]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#090D16]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-neutral-950 text-white dark:bg-white dark:text-neutral-950">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white">
                  Commonly AI
                </p>
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  {isAgentMode ? 'Workspace agent · takes real actions' : 'Built-in assistant'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {isAgentMode && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('/security/assistant');
                    setOpen(false);
                  }}
                  title="Open full workspace"
                  aria-label="Open full Commonly AI page"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                    setLastFailedPrompt(null);
                  }}
                  title="New chat"
                  aria-label="Clear chat"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Commonly AI"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:hover:bg-neutral-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Messages area */}
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {isAgentMode && capabilities && !capabilities.aiConfigured && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                <strong>AI not configured:</strong> Set <code className="font-mono">GEMINI_API_KEY</code> on the server to enable live actions.
              </div>
            )}

            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800 dark:bg-[#0F172A] dark:text-neutral-300">
                  <p className="font-semibold text-neutral-950 dark:text-white">
                    {isAgentMode
                      ? 'Ask me to do something in your workspace'
                      : 'Hi! How can I help today?'}
                  </p>
                  <p className="mt-1">
                    {isAgentMode
                      ? 'I can navigate pages, switch theme, list your GitHub repos, connect & scan repos, triage findings, post comments, generate reports, and clear sample data using your workspace permissions.'
                      : 'Ask which tool fits your task, get help drafting docs or fixing sign-in errors, or learn how any Commonly feature works.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Try asking
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-neutral-800 dark:bg-[#090D16] dark:text-neutral-200 dark:hover:border-neutral-600 dark:hover:bg-[#111827]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {msg.executedActions && msg.executedActions.length > 0 && (
                    <div className="mb-1.5 flex w-[92%] flex-col gap-1">
                      {msg.executedActions.map((act, idx) => (
                        <div
                          key={`${act.tool}-${idx}`}
                          className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug ${
                            act.status === 'ok'
                              ? 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-800 dark:bg-[#0F172A] dark:text-neutral-300'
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
                    className={`max-w-[90%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-800 dark:bg-[#0F172A] dark:text-neutral-100'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msg.actions.map((act) => (
                        <button
                          key={`${act.route}-${act.tab ?? ''}-${act.label}`}
                          type="button"
                          onClick={() => {
                            onNavigate(act.route, act.tab);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-900 transition-colors hover:border-[#2563EB] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-100 dark:hover:border-[#60A5FA] dark:hover:text-[#60A5FA]"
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

            {sending && (
              <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-neutral-900 dark:text-white" aria-hidden="true" />
                <span>{isAgentMode ? 'Working on it...' : 'Thinking...'}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
              >
                <p>{error}</p>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedPrompt, false)}
                    className="rounded-lg bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-800"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#090D16]"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isAgentMode
                    ? 'Tell Commonly AI what to do...'
                    : 'Ask Commonly AI...'
                }
                aria-label="Message Commonly AI"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 placeholder:text-neutral-500 focus:border-[#2563EB] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-[#60A5FA] dark:focus:bg-[#0F172A]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-950 text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-40 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-neutral-500 dark:text-neutral-400">
              {isAgentMode
                ? 'Actions follow your workspace role. Enter to send.'
                : "Don't paste passwords, OTPs, or secret keys. Enter to send."}
            </p>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Commonly AI Assistant"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-neutral-950 bg-neutral-950 px-4 text-sm font-semibold text-white transition-colors hover:border-neutral-800 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] active:border-[#2563EB] dark:border-white dark:bg-white dark:text-neutral-950 dark:hover:border-neutral-200 dark:hover:bg-neutral-200 dark:focus-visible:outline-[#60A5FA]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Ask AI</span>
        </button>
      )}
    </div>
  );
}
