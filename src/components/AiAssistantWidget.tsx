import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowRight, Bot, Loader2, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { getApiUrl } from '../lib/apiBase';
import type { AppRoute } from '../types/commonly';

interface SuggestedAction {
  label: string;
  route: AppRoute;
  tab?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: SuggestedAction[];
}

interface AiAssistantWidgetProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, tab?: string) => void;
}

const STARTER_PROMPTS = [
  'Which tool should I use?',
  'Help me draft a client proposal',
  'I am getting a sign-in domain error',
  'How do Trivy & OSV scans work?',
];

export function AiAssistantWidget({ currentRoute, onNavigate }: AiAssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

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
      const res = await fetch(getApiUrl('/api/assistant/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentRoute,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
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

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: String(json.reply || ''),
          actions,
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
          className="animate-fade-up flex h-[min(540px,80vh)] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-2 border-neutral-950 bg-white shadow-[6px_6px_0_#1D4ED8] dark:border-neutral-600 dark:bg-[#0F172A] dark:shadow-[6px_6px_0_#E11D48]"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b-2 border-neutral-950 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-[#090D16]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E11D48] text-white">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-extrabold tracking-tight text-neutral-950 dark:text-white">
                  Commonly AI
                </p>
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Built-in workspace assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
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
            {messages.length === 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800 dark:bg-[#0C1220] dark:text-neutral-300">
                  <p className="font-bold text-neutral-950 dark:text-white">
                    Hi! How can I help today?
                  </p>
                  <p className="mt-1">
                    Ask which tool fits your task, get help drafting docs or fixing sign-in errors, or learn how any Commonly feature works.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Quick prompts
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="cartoon-chip rounded-xl border border-neutral-300 bg-white px-3 py-2 text-left text-xs font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-200"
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
                  <div
                    className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-neutral-950 text-white dark:bg-[#2563EB] dark:text-white'
                        : 'border border-neutral-200 bg-neutral-50 text-neutral-900 dark:border-neutral-700 dark:bg-[#090D16] dark:text-neutral-100'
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
                            setOpen(false);
                          }}
                          className="cartoon-pop inline-flex items-center gap-1 rounded-lg border border-[#1D4ED8] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] dark:border-[#60A5FA] dark:bg-[#090D16] dark:text-[#60A5FA]"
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
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E11D48]" aria-hidden="true" />
                <span>Thinking...</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
              >
                <p>{error}</p>
                {lastFailedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastFailedPrompt, false)}
                    className="rounded-lg bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-800"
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
                placeholder="Ask Commonly AI..."
                aria-label="Message Commonly AI"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-950 placeholder:text-neutral-500 focus:border-[#1D4ED8] focus:bg-white focus:outline-none dark:border-neutral-700 dark:bg-[#0F172A] dark:text-white dark:placeholder:text-neutral-400 dark:focus:border-[#60A5FA] dark:focus:bg-[#0F172A]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-950 text-white transition-colors hover:bg-[#E11D48] disabled:opacity-40 dark:bg-[#E11D48] dark:hover:bg-[#FB7185]"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-neutral-400">
              Don&apos;t paste passwords, OTPs, or secret keys. Enter to send.
            </p>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Commonly AI Assistant"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-neutral-950 bg-neutral-950 px-4 text-sm font-bold text-white transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out hover:border-neutral-800 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] active:scale-[0.97] active:border-[#2563EB] active:bg-[#2563EB] active:text-white active:shadow-[0_0_20px_rgba(37,99,235,0.6)] dark:border-white dark:bg-white dark:text-neutral-950 dark:hover:border-neutral-100 dark:hover:bg-neutral-100 dark:focus-visible:outline-[#60A5FA] dark:active:border-[#60A5FA] dark:active:bg-[#60A5FA] dark:active:text-neutral-950 dark:active:shadow-[0_0_22px_rgba(96,165,250,0.65)]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Ask AI</span>
        </button>
      )}
    </div>
  );
}
