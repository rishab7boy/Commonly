import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { getScamCheckCopy } from '../i18n/scamCheck';
import {
  analyze,
  RULES,
  type ScamAnalysisResult,
  type ScamRiskLevel,
  type ScamSignalId,
} from '../utils/scamCheck/analyzer';
import type { AppRoute, Language } from '../types/commonly';

interface ScamCheckPageProps {
  language: Language;
  onNavigate?: (route: AppRoute) => void;
}

const RULE_WEIGHT_ROWS: Array<{ id: ScamSignalId; points: number }> = [
  { id: 'secret', points: RULES.secret.points },
  { id: 'threat', points: RULES.threat.points },
  { id: 'reward', points: RULES.reward.points },
  { id: 'link-shortener', points: 25 },
  { id: 'link-domain', points: 25 },
  { id: 'urgency', points: RULES.urgency.points },
  { id: 'action', points: RULES.action.points },
  { id: 'link-http', points: 10 },
];

function getLevelStyles(level: ScamRiskLevel): {
  badge: string;
  bar: string;
  panel: string;
  score: string;
} {
  if (level === 'High risk') {
    return {
      badge:
        'border-red-300 bg-red-50 text-red-800 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-200',
      bar: 'bg-red-600 dark:bg-red-500',
      panel:
        'border-red-200 bg-red-50/40 dark:border-red-900/70 dark:bg-red-950/20',
      score: 'text-red-700 dark:text-red-300',
    };
  }
  if (level === 'Be careful') {
    return {
      badge:
        'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-200',
      bar: 'bg-amber-500 dark:bg-amber-400',
      panel:
        'border-amber-200 bg-amber-50/40 dark:border-amber-900/70 dark:bg-amber-950/20',
      score: 'text-amber-800 dark:text-amber-300',
    };
  }
  return {
    badge:
      'border-neutral-300 bg-neutral-100 text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200',
    bar: 'bg-neutral-500 dark:bg-neutral-400',
    panel:
      'border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-[#161616]',
    score: 'text-neutral-900 dark:text-neutral-100',
  };
}

export function ScamCheckPage({ language, onNavigate }: ScamCheckPageProps) {
  const copy = getScamCheckCopy(language);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<ScamAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError(copy.emptyError);
      setResult(null);
      return;
    }
    setError(null);
    setCopyStatus('idle');
    setResult(analyze(message));
  };

  const handleSampleClick = (sampleMessage: string) => {
    setMessage(sampleMessage);
    setError(null);
    setCopyStatus('idle');
    setResult(analyze(sampleMessage));
  };

  const handleClear = () => {
    setMessage('');
    setResult(null);
    setError(null);
    setCopyStatus('idle');
  };

  // Copies only the check summary (score, level, matched rules, helpline) — never raw pasted text.
  const handleCopySummary = async () => {
    if (!result) return;
    const lines = [
      `${copy.title} — ${copy.scoreLabel}: ${result.score}/100 (${copy.levelLabels[result.level]})`,
      ...result.signals.map(
        (s) => `- ${copy.signalReasons[s.id]} [${s.match}] (+${s.points})`
      ),
      copy.lowScoreDisclaimer,
      `${copy.helplineHeading}: 1930 | ${copy.portalUrl}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('failed');
      window.setTimeout(() => setCopyStatus('idle'), 2500);
    }
  };

  const styles = result ? getLevelStyles(result.level) : null;

  return (
    <div className="animate-fade-up mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate('/tools')}
          className="mb-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{copy.backToolsLabel}</span>
        </button>
      )}

      {/* Header */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#E11D48] dark:text-[#FB7185]">
          {copy.badge}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          {copy.title}
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
          {copy.subtitle}
        </p>
      </div>

      {/* Privacy notice (applies to this ScamCheck page only) */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-200">
        <ShieldCheck
          className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white"
          aria-hidden="true"
        />
        <div className="space-y-0.5">
          <p className="font-semibold text-neutral-950 dark:text-white">
            {copy.privacyTitle}
          </p>
          <p className="leading-relaxed text-neutral-600 dark:text-neutral-300">
            {copy.privacyBody}
          </p>
        </div>
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]"
      >
        <label
          htmlFor="scam-check-input"
          className="block text-sm font-semibold text-neutral-950 dark:text-white"
        >
          {copy.inputLabel}
        </label>
        <textarea
          id="scam-check-input"
          rows={5}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (error) setError(null);
            if (copyStatus !== 'idle') setCopyStatus('idle');
          }}
          placeholder={copy.inputPlaceholder}
          autoComplete="off"
          spellCheck={false}
          className="mt-2.5 w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
        />
        <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
          {copy.inputHint}
        </p>

        {/* One-click browser-only sample messages */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
            {copy.samplesLabel}
          </span>
          {copy.samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleSampleClick(sample.message)}
              className="rounded-lg border border-neutral-300 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-800 transition-colors hover:border-neutral-950 hover:bg-white dark:border-neutral-700 dark:bg-[#0F172A] dark:text-neutral-200 dark:hover:border-white"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 text-sm font-medium text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <span>{copy.checkButton}</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={!message && !result && !error}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{copy.clearButton}</span>
          </button>
        </div>
      </form>

      {/* Results */}
      {result && styles && (
        <section
          aria-live="polite"
          aria-label={copy.resultHeading}
          className={`mt-8 space-y-6 rounded-2xl border p-6 sm:p-8 ${styles.panel}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {copy.resultHeading}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-semibold ${styles.badge}`}
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.levelLabels[result.level]}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopySummary()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:bg-[#0F0F0F] dark:text-neutral-200 dark:hover:border-white"
                >
                  {copyStatus === 'copied' ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {copyStatus === 'copied'
                      ? copy.copiedSummaryLabel
                      : copyStatus === 'failed'
                        ? copy.copyFailedLabel
                        : copy.copySummaryButton}
                  </span>
                </button>
              </div>
              <p className="text-sm text-neutral-700 dark:text-neutral-300">
                {copy.levelSummaries[result.level]}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {copy.scoreLabel}
              </p>
              <p className="mt-1 font-mono text-4xl font-bold tabular-nums tracking-tight">
                <span className={styles.score}>{result.score}</span>
                <span className="ml-1 text-base font-medium text-neutral-500 dark:text-neutral-400">
                  {copy.outOf}
                </span>
              </p>
            </div>
          </div>

          {/* Score meter */}
          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={result.score}
            aria-label={copy.scoreLabel}
          >
            <div
              className={`h-full transition-all duration-300 ${styles.bar}`}
              style={{ width: `${result.score}%` }}
            />
          </div>

          {/* Low score disclaimer */}
          <div className="flex items-start gap-2.5 rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-800 dark:border-neutral-700 dark:bg-[#0F0F0F] dark:text-neutral-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{copy.lowScoreDisclaimer}</p>
          </div>

          {/* Warning signs */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
              {copy.signalsHeading}
            </h2>
            {result.signals.length === 0 ? (
              <p className="rounded-xl border border-neutral-200 bg-white px-4 py-4 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-300">
                {copy.noSignalsText}
              </p>
            ) : (
              <ul className="space-y-3">
                {result.signals.map((signal, index) => (
                  <li
                    key={`${signal.id}-${signal.match}-${index}`}
                    className="rounded-xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#121212]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {copy.signalReasons[signal.id]}
                      </p>
                      <span className="font-mono text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                        +{signal.points} {copy.pointsSuffix}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {copy.matchedTextLabel}:
                      </span>{' '}
                      <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
                        {signal.match}
                      </code>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* What to do next & helpline (always visible) */}
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
          <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
            {copy.nextStepsHeading}
          </h2>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
            {copy.nextSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-neutral-300 font-mono text-xs font-semibold text-neutral-800 dark:border-neutral-700 dark:text-neutral-200">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
              {copy.helplineHeading}
            </h2>
            <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              {copy.helplineBody}
            </p>
            <p className="pt-2 font-mono text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
              1930
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <a
              href="tel:1930"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              <span>{copy.helplineNumberLabel}</span>
            </a>
            <a
              href={copy.portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-900 transition-colors hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-white"
            >
              <span>{copy.helplinePortalLabel}</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </section>
      </div>

      {/* How the risk score works */}
      <section className="mt-10 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
        <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
          {copy.scoringHeading}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
          {copy.scoringIntro}
        </p>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {copy.scoringThresholds.map((tier) => (
            <div
              key={tier.range}
              className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#0F172A]"
            >
              <p className="font-mono text-sm font-bold text-neutral-950 tabular-nums dark:text-white">
                {tier.range}
              </p>
              <p className="mt-1 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {tier.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                {tier.meaning}
              </p>
            </div>
          ))}
        </div>

        <h3 className="mt-6 text-sm font-bold text-neutral-950 dark:text-white">
          {copy.scoringRulesHeading}
        </h3>
        <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {RULE_WEIGHT_ROWS.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between gap-4 bg-white px-4 py-2.5 text-xs sm:text-sm dark:bg-[#0F0F0F]"
              >
                <span className="text-neutral-700 dark:text-neutral-300">
                  {copy.scoringRuleLabels[row.id]}
                </span>
                <span className="shrink-0 font-mono font-semibold text-neutral-950 tabular-nums dark:text-white">
                  +{row.points} {copy.pointsSuffix}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Common scam patterns guide */}
      <section className="mt-10 space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
            {copy.patternsHeading}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {copy.patternsIntro}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {copy.patterns.map((pattern) => (
            <article
              key={pattern.title}
              className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#121212]"
            >
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                {pattern.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {pattern.description}
              </p>
              <p className="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
                {pattern.watchFor}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mt-10 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
        <h2 className="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
          {copy.faqHeading}
        </h2>
        <div className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
          {copy.faqs.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={faq.question} className="py-3">
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[40px] w-full items-center justify-between gap-4 text-left text-sm font-semibold text-neutral-950 dark:text-white"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="mt-2 pb-1 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {faq.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Scope / limitations note (no invented statistics) */}
      <p className="mt-6 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
        {copy.limitationsNote}
      </p>
    </div>
  );
}
