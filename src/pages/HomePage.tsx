import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Briefcase,
  ChevronDown,
  FileText,
  FileUp,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Mic,
  MicOff,
  Play,
  Plus,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { HeroCartoonDoodles, LeafMascot } from '../components/CartoonEffects';
import { getTranslations } from '../i18n/translations';
import { getLiveSuggestions, TOOL_DIRECTORY } from '../utils/problemRouter';
import type { AppRoute, Language, SearchMode } from '../types/commonly';

interface HomePageProps {
  language: Language;
  onSearchProblem: (query: string, mode: SearchMode) => Promise<void>;
  isSearching: boolean;
  onNavigateWithTab: (route: AppRoute, tab?: string) => void;
  onToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const MODE_OPTIONS: Array<{ value: SearchMode; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'form', label: 'Form' },
  { value: 'document', label: 'Document' },
  { value: 'calculator', label: 'Calculator' },
  { value: 'tool', label: 'Tool' },
];

export function HomePage({
  language,
  onSearchProblem,
  isSearching,
  onNavigateWithTab,
  onToast,
}: HomePageProps) {
  const t = getTranslations(language);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('auto');
  const [error, setError] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [dismissedSuggestions, setDismissedSuggestions] = useState(false);

  const [promptIndex, setPromptIndex] = useState(0);
  const [typedLength, setTypedLength] = useState(0);
  const [isDeletingPrompt, setIsDeletingPrompt] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [cursorOn, setCursorOn] = useState(true);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Capability counts derived strictly from real working tools (no fake stats)
  const toolCount = TOOL_DIRECTORY.length;
  const categoryCount = useMemo(
    () => new Set(TOOL_DIRECTORY.map((item) => item.category)).size,
    []
  );

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop errors
      }
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMotion(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  // Scroll-reveal observer for sections below the fold
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.scroll-reveal'));
    if (nodes.length === 0) return;

    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  // Close menus on outside click
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
      }
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setIsFocused(false);
        setActiveSuggestionIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Typewriter prompt effect
  useEffect(() => {
    if (prefersReducedMotion || query.length > 0 || isSearching) return;
    const prompts = t.home.rotatingPrompts;
    const fullText = prompts[promptIndex % prompts.length] || t.home.inputPlaceholder;

    let delay = isDeletingPrompt ? 18 : 32;
    if (!isDeletingPrompt && typedLength >= fullText.length) {
      delay = 2200;
    } else if (isDeletingPrompt && typedLength === 0) {
      delay = 260;
    }

    const timer = window.setTimeout(() => {
      if (!isDeletingPrompt) {
        if (typedLength < fullText.length) {
          setTypedLength((prev) => prev + 1);
        } else {
          setIsDeletingPrompt(true);
        }
      } else {
        if (typedLength > 0) {
          setTypedLength((prev) => prev - 1);
        } else {
          setIsDeletingPrompt(false);
          setPromptIndex((prev) => (prev + 1) % prompts.length);
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    prefersReducedMotion,
    query.length,
    isSearching,
    t.home.rotatingPrompts,
    t.home.inputPlaceholder,
    promptIndex,
    typedLength,
    isDeletingPrompt,
  ]);

  useEffect(() => {
    setPromptIndex(0);
    setTypedLength(0);
    setIsDeletingPrompt(false);
  }, [language]);

  useEffect(() => {
    if (prefersReducedMotion || query.length > 0 || isSearching) return;
    const timer = window.setInterval(() => {
      setCursorOn((prev) => !prev);
    }, 520);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, query.length, isSearching]);

  const suggestions = useMemo(() => {
    if (query.trim().length === 0) return [];
    return getLiveSuggestions(query, searchMode);
  }, [query, searchMode]);

  const showSuggestions =
    isFocused && !isSearching && !dismissedSuggestions && query.trim().length > 0 && suggestions.length > 0;

  useEffect(() => {
    setActiveSuggestionIdx(-1);
  }, [query, searchMode]);

  const runSearch = async (raw: string, mode: SearchMode = searchMode) => {
    if (isSearching) return;
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(t.home.emptyError);
      textareaRef.current?.focus();
      onToast?.(t.home.emptyError, 'error');
      return;
    }
    setError(null);
    setDismissedSuggestions(true);
    setPlusMenuOpen(false);
    await onSearchProblem(trimmed, mode);
  };

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    await runSearch(query, searchMode);
  };

  const handleChipClick = async (chipText: string) => {
    setQuery(chipText);
    setError(null);
    setDismissedSuggestions(true);
    await runSearch(chipText, searchMode);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (showSuggestions) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedSuggestions(true);
        setActiveSuggestionIdx(-1);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && activeSuggestionIdx >= 0) {
        e.preventDefault();
        const picked = suggestions[activeSuggestionIdx];
        if (picked) {
          onNavigateWithTab(picked.route, picked.tab);
        }
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const toggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setQuery((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          setDismissedSuggestions(false);
          setError(null);
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        onToast?.('Voice input stopped. Please type your request instead.', 'info');
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const currentPromptText =
    t.home.rotatingPrompts[promptIndex % t.home.rotatingPrompts.length] || t.home.inputPlaceholder;
  const activePlaceholder =
    query.length > 0
      ? t.home.inputPlaceholder
      : prefersReducedMotion
        ? currentPromptText
        : `${currentPromptText.slice(0, typedLength)}${cursorOn ? '▍' : ''}`;

  const quickAttachItems: Array<{ label: string; route: AppRoute; tab: string; icon: typeof FileUp }> = [
    { label: 'Form Auto-Fill Assistant', route: '/forms', tab: 'assistant', icon: Wand2 },
    { label: 'Upload a blank PDF form', route: '/forms', tab: 'upload', icon: FileUp },
    { label: 'Business & Software Teams', route: '/workspace', tab: 'invoice', icon: Briefcase },
    { label: 'Turn images into a PDF', route: '/tools', tab: 'image-to-pdf', icon: ImageIcon },
    { label: 'Merge PDF files locally', route: '/tools', tab: 'pdf-merge', icon: FileText },
    { label: 'Document checklist builder', route: '/calculators', tab: 'checklist', icon: ListChecks },
  ];

  return (
    <div className="animate-fade-up">
      {/* Hero & Frosted-Glass Problem Finder */}
      <section className="web-hero-bg relative overflow-hidden">
        <HeroCartoonDoodles />
        <div className="relative z-10 mx-auto max-w-4xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-4">
              <p className="text-xs font-extrabold tracking-[0.14em] text-[#E11D48] dark:text-[#FB7185]">
                {t.brand.statement}
              </p>
              <h1 className="text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl md:text-[3.5rem] md:leading-[1.08] [text-wrap:balance] dark:text-white">
                {t.home.headline}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-300">
                {t.home.subline}
              </p>
            </div>
            <div className="hidden sm:block pt-2">
              <LeafMascot thinking={isSearching} />
            </div>
          </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate aria-busy={isSearching}>
          <div ref={searchBoxRef} className="relative">
            {/* Frosted glass shell with soft ice-blue glow & subtle border shimmer */}
            <div
              className={`search-glass-shell relative overflow-visible rounded-[26px] p-[1px] ${
                isFocused || isSearching ? 'is-active' : ''
              }`}
            >
              {/* Animated thin ice-blue border shimmer overlay */}
              {(isFocused || isSearching) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]"
                >
                  <div className="search-glass-shimmer absolute inset-x-0 top-0 h-[1.5px]" />
                  <div className="search-glass-shimmer absolute inset-x-0 bottom-0 h-[1.5px] opacity-80" />
                </div>
              )}

              <div className="relative rounded-[25px] bg-white/85 px-3 py-2.5 sm:px-4 sm:py-3 dark:bg-[#111113]/88">
                <label htmlFor="problem-input" className="sr-only">
                  {t.home.inputLabel}
                </label>

                <textarea
                  ref={textareaRef}
                  id="problem-input"
                  rows={2}
                  value={query}
                  readOnly={isSearching}
                  aria-busy={isSearching}
                  aria-autocomplete="list"
                  aria-expanded={showSuggestions}
                  aria-controls="problem-suggestions"
                  aria-activedescendant={
                    showSuggestions && activeSuggestionIdx >= 0
                      ? `problem-suggestion-${suggestions[activeSuggestionIdx]?.id}`
                      : undefined
                  }
                  onFocus={() => setIsFocused(true)}
                  onKeyDown={handleKeyDown}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDismissedSuggestions(false);
                    if (error) setError(null);
                  }}
                  placeholder={activePlaceholder}
                  className={`w-full resize-none bg-transparent px-1 py-1 text-base leading-relaxed text-neutral-950 placeholder:text-neutral-500 focus:outline-none dark:text-white dark:placeholder:text-neutral-400 ${
                    isSearching ? 'cursor-wait opacity-70' : ''
                  }`}
                />

                {/* Bottom control bar: Plus (left) + Mode dropdown | Mic (if supported) + Round Send Arrow (right) */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/75 pt-2.5 dark:border-neutral-800/80">
                  <div className="flex items-center gap-2">
                    {/* Plus / Attach quick menu */}
                    <div ref={plusMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setPlusMenuOpen((prev) => !prev)}
                        aria-label="Quick attach or open file tool"
                        aria-expanded={plusMenuOpen}
                        aria-haspopup="menu"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-neutral-500 dark:focus-visible:outline-white"
                      >
                        <Plus
                          className={`h-4 w-4 transition-transform duration-150 ${plusMenuOpen ? 'rotate-45' : ''}`}
                          aria-hidden="true"
                        />
                      </button>

                      {plusMenuOpen && (
                        <div
                          role="menu"
                          className="absolute left-0 bottom-full mb-2 z-30 w-64 rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-lg dark:border-neutral-800 dark:bg-[#141416]"
                        >
                          <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                            Start with a file or list
                          </p>
                          {quickAttachItems.map((item) => {
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.label}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setPlusMenuOpen(false);
                                  onNavigateWithTab(item.route, item.tab);
                                }}
                                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-neutral-800 transition-colors hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                              >
                                <Icon className="h-4 w-4 shrink-0 text-neutral-500 dark:text-neutral-400" aria-hidden="true" />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Mode Dropdown */}
                    <div className="relative inline-flex items-center">
                      <label htmlFor="search-mode-select" className="sr-only">
                        Search mode
                      </label>
                      <select
                        id="search-mode-select"
                        value={searchMode}
                        onChange={(e) => setSearchMode(e.target.value as SearchMode)}
                        className="min-h-[44px] appearance-none rounded-full border border-neutral-200 bg-white/90 pl-3.5 pr-8 text-xs font-medium text-neutral-900 transition-colors hover:border-neutral-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:border-neutral-500 dark:focus-visible:outline-white"
                      >
                        {MODE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-neutral-500 dark:text-neutral-400"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="hidden sm:inline text-xs text-neutral-500 dark:text-neutral-400 pr-1">
                      {isSearching ? t.home.findingButton : 'Enter to search'}
                    </span>

                    {/* Mic button (rendered ONLY if browser supports Web Speech API) */}
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        disabled={isSearching}
                        aria-label={isListening ? 'Stop voice input' : 'Use voice input'}
                        aria-pressed={isListening}
                        title={isListening ? 'Listening... click to stop' : 'Speak your request'}
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white ${
                          isListening
                            ? 'border-sky-400 bg-sky-50 text-sky-900 dark:border-sky-400/70 dark:bg-sky-950/60 dark:text-sky-200'
                            : 'border-neutral-200 bg-white/90 text-neutral-700 hover:border-neutral-400 hover:text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-white'
                        }`}
                      >
                        {isListening ? (
                          <MicOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Mic className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    )}

                    {/* Round send arrow button */}
                    <button
                      type="submit"
                      disabled={isSearching}
                      aria-label={isSearching ? t.home.findingButton : t.home.findButton}
                      title={isSearching ? t.home.findingButton : t.home.findButton}
                      className="cartoon-pop inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-neutral-950 bg-[#E11D48] text-white disabled:cursor-wait disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] dark:border-white"
                    >
                      {isSearching ? (
                        <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowUp className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Keyboard-navigable Live Suggestions Dropdown */}
            {showSuggestions && (
              <ul
                id="problem-suggestions"
                role="listbox"
                aria-label="Matching tools"
                className="absolute inset-x-0 top-full mt-2 z-30 max-h-80 overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-800 dark:bg-[#121214]"
              >
                {suggestions.map((item, idx) => {
                  const isActive = idx === activeSuggestionIdx;
                  return (
                    <li
                      key={item.id}
                      id={`problem-suggestion-${item.id}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveSuggestionIdx(idx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onNavigateWithTab(item.route, item.tab)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'bg-neutral-100 text-neutral-950 dark:bg-neutral-800 dark:text-white'
                            : 'text-neutral-800 hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-800/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.title}</p>
                          <p className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                            {item.category} · {item.description}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Visible primary CTA button row + empty-input validation message */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {error ? (
              <p role="alert" className="text-sm font-medium text-neutral-950 dark:text-white">
                {error}
              </p>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Works instantly in your browser. No account or API key required.
              </p>
            )}
            <button
              type="submit"
              disabled={isSearching}
              className="cartoon-pop inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border-2 border-neutral-950 bg-[#1D4ED8] px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap shrink-0 disabled:cursor-wait disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] dark:border-white dark:bg-[#E11D48]"
            >
              <span>{isSearching ? t.home.findingButton : t.home.findButton}</span>
              {isSearching ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Direct quick-launch row for new capabilities */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigateWithTab('/forms', 'assistant')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 transition-colors hover:border-neutral-950 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#121212] dark:text-neutral-100 dark:hover:border-white"
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auto-Fill Assistant</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateWithTab('/workspace', 'invoice')}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 text-xs font-semibold text-neutral-900 transition-colors hover:border-neutral-950 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#121212] dark:text-neutral-100 dark:hover:border-white"
            >
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Business & Company Tools</span>
            </button>
          </div>

          {/* 4-step promise strip aligned with the intro video */}
          <p className="text-xs font-medium tracking-wide text-neutral-600 dark:text-neutral-400">
            Describe it · Follow the steps · Review it · Download it
          </p>

          {/* ~600ms monochrome shimmer skeleton shown while searching */}
          {isSearching && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3 dark:border-neutral-800 dark:bg-[#121212]"
            >
              <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                {t.home.findingButton}
              </p>
              <div className="animate-shimmer-skeleton h-4 w-1/3 rounded-md" />
              <div className="animate-shimmer-skeleton h-6 w-2/3 rounded-md" />
              <div className="animate-shimmer-skeleton h-4 w-full rounded-md" />
            </div>
          )}
        </form>

        {/* Example Chips */}
        <div className="mt-6 space-y-2.5">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            {t.home.chipsLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {t.home.chips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isSearching}
                onClick={() => void handleChipClick(chip)}
                className="cartoon-chip min-h-[44px] rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-2 text-left text-sm text-neutral-800 hover:border-neutral-950 hover:bg-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-200 dark:hover:border-white dark:hover:bg-[#1A1A1A] dark:focus-visible:outline-white"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Real capability summary counters (computed directly from TOOL_DIRECTORY) */}
        <div className="mt-10 grid grid-cols-3 gap-3 border-t border-neutral-200 pt-6 dark:border-neutral-800">
          <div>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-neutral-950 sm:text-3xl dark:text-white">
              <AnimatedCounter value={toolCount} decimals={0} />
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">Working tools</p>
          </div>
          <div>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-neutral-950 sm:text-3xl dark:text-white">
              <AnimatedCounter value={categoryCount} decimals={0} />
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">Categories</p>
          </div>
          <div>
            <p className="text-2xl font-bold tracking-tight tabular-nums text-neutral-950 sm:text-3xl dark:text-white">
              <AnimatedCounter value={0} decimals={0} />
            </p>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              File uploads to server
            </p>
          </div>
        </div>
        </div>
      </section>

      {/* Slow scrolling task ticker */}
      <section
        aria-label={t.home.tickerLabel}
        className="border-y-2 border-neutral-950 bg-[#1D4ED8] py-3.5 overflow-hidden dark:border-[#FB7185]/70 dark:bg-[#0F172A]"
      >
        <div className="animate-ticker">
          {[...t.home.tickerItems, ...t.home.tickerItems].map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="mx-6 inline-flex items-center gap-6 text-sm font-bold tracking-wide text-white whitespace-nowrap"
            >
              <span>{item}</span>
              <span aria-hidden="true" className="text-[#FDA4AF]">
                ✦
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Popular Problems (6 Cards) */}
      <section className="scroll-reveal mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            {t.home.popularTitle}
          </h2>
          <p className="text-base text-neutral-600 dark:text-neutral-400">
            {t.home.popularSubtitle}
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {t.home.popularCards.map((card, idx) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateWithTab(card.route, card.tab)}
              className="cartoon-card group flex flex-col justify-between rounded-2xl border-neutral-950/20 bg-white p-6 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E11D48] dark:border-neutral-700 dark:bg-[#0F172A]"
            >
              <div className="space-y-3">
                <p
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    idx % 2 === 0
                      ? 'text-[#E11D48] dark:text-[#FB7185]'
                      : 'text-[#1D4ED8] dark:text-[#60A5FA]'
                  }`}
                >
                  {card.kicker}
                </p>
                <h3 className="text-lg font-semibold text-neutral-950 dark:text-white">
                  {card.title}
                </h3>
                <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {card.description}
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm font-medium text-neutral-950 dark:text-white">
                <span>{card.actionLabel}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 4-Step How It Works */}
      <section className="scroll-reveal border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0E0E0E]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              {t.home.howItWorksTitle}
            </h2>
            <p className="text-base text-neutral-600 dark:text-neutral-400">
              {t.home.howItWorksSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {t.home.steps.map((step) => (
              <div
                key={step.number}
                className="cartoon-card rounded-2xl border border-neutral-200 bg-white p-6 hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:hover:border-white"
              >
                <p className="cartoon-wiggle-hover inline-block font-mono text-sm font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
                  {step.number}
                </p>
                <h3 className="mt-3 text-lg font-semibold text-neutral-950 dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust & Safeguards */}
      <section className="scroll-reveal border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0A0A0A]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
                {t.home.trustTitle}
              </h2>
              <p className="text-base text-neutral-600 dark:text-neutral-400">
                {t.home.trustSubtitle}
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {t.home.trustPoints.map((point) => (
              <div
                key={point.title}
                className="cartoon-card rounded-2xl border border-neutral-200 bg-neutral-50 p-6 hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:hover:border-white"
              >
                <h3 className="text-base font-semibold text-neutral-950 dark:text-white">
                  {point.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {point.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final section: Watch Intro Video (42s vertical MP4) */}
      <section className="scroll-reveal border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0E0E0E]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-14 sm:flex-row sm:items-center sm:px-6">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
              42-second vertical intro
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              Watch how COMMONLY works
            </h2>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              See the full story — Describe it, Follow the steps, Review it, Download it — and download the vertical 1080×1920 MP4 with music.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateWithTab('/intro')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Watch intro video</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
