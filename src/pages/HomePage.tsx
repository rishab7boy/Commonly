import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { getTranslations } from '../i18n/translations';
import type { AppRoute, Language } from '../types/commonly';

interface HomePageProps {
  language: Language;
  onSearchProblem: (query: string) => Promise<void>;
  isSearching: boolean;
  onNavigateWithTab: (route: AppRoute, tab?: string) => void;
}

export function HomePage({
  language,
  onSearchProblem,
  isSearching,
  onNavigateWithTab,
}: HomePageProps) {
  const t = getTranslations(language);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [promptIndex, setPromptIndex] = useState(0);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;

    const timer = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % t.home.rotatingPrompts.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [t.home.rotatingPrompts.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setError(t.home.emptyError);
      return;
    }
    setError(null);
    await onSearchProblem(trimmed);
  };

  const handleChipClick = async (chipText: string) => {
    setQuery(chipText);
    setError(null);
    await onSearchProblem(chipText);
  };

  const activePlaceholder =
    query.length === 0 ? t.home.rotatingPrompts[promptIndex] || t.home.inputPlaceholder : t.home.inputPlaceholder;

  return (
    <div className="animate-fade-up">
      {/* Hero & Problem Finder */}
      <section className="mx-auto max-w-4xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16">
        <div className="space-y-4">
          <p className="text-xs font-semibold tracking-[0.14em] text-neutral-500 dark:text-neutral-400">
            {t.brand.statement}
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl md:text-[3.5rem] md:leading-[1.08] [text-wrap:balance] dark:text-white">
            {t.home.headline}
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-300">
            {t.home.subline}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
          <div className="rounded-2xl border border-neutral-300 bg-white p-3 transition-colors focus-within:border-neutral-950 dark:border-neutral-700 dark:bg-[#121212] dark:focus-within:border-white">
            <label htmlFor="problem-input" className="sr-only">
              {t.home.inputLabel}
            </label>
            <textarea
              id="problem-input"
              rows={3}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (error) setError(null);
              }}
              placeholder={activePlaceholder}
              className="w-full resize-none bg-transparent px-2 py-2 text-base text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-white dark:placeholder:text-neutral-500"
            />
            <div className="mt-2 flex flex-col gap-3 border-t border-neutral-100 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-800">
              <p className="px-2 text-xs text-neutral-500 dark:text-neutral-400">
                {t.brand.tagline}
              </p>
              <button
                type="submit"
                disabled={isSearching}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-neutral-800 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
              >
                <span>{isSearching ? t.home.findingButton : t.home.findButton}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
              {error}
            </p>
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
                onClick={() => handleChipClick(chip)}
                className="min-h-[44px] rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-2 text-left text-sm text-neutral-800 transition-colors hover:border-neutral-950 hover:bg-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-200 dark:hover:border-white dark:hover:bg-[#1A1A1A] dark:focus-visible:outline-white"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Slow scrolling task ticker */}
      <section
        aria-label={t.home.tickerLabel}
        className="border-y border-neutral-200 bg-neutral-50 py-3.5 overflow-hidden dark:border-neutral-800 dark:bg-[#101010]"
      >
        <div className="animate-ticker">
          {[...t.home.tickerItems, ...t.home.tickerItems].map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="mx-6 inline-flex items-center gap-6 text-sm font-medium text-neutral-700 whitespace-nowrap dark:text-neutral-300"
            >
              <span>{item}</span>
              <span aria-hidden="true" className="text-neutral-400 dark:text-neutral-600">
                /
              </span>
            </span>
          ))}
        </div>
      </section>

      {/* Popular Problems (6 Cards) */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            {t.home.popularTitle}
          </h2>
          <p className="text-base text-neutral-600 dark:text-neutral-400">
            {t.home.popularSubtitle}
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {t.home.popularCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateWithTab(card.route, card.tab)}
              className="hover-lift group flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 text-left transition-colors hover:border-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:hover:border-white dark:focus-visible:outline-white"
            >
              <div className="space-y-3">
                <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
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
      <section className="border-t border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#0E0E0E]">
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
                className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]"
              >
                <p className="font-mono text-sm font-semibold tabular-nums text-neutral-500 dark:text-neutral-400">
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
      <section className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0A0A0A]">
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
                className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-[#121212]"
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
    </div>
  );
}
