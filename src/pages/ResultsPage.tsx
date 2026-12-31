import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Info } from 'lucide-react';
import { getToolEntry } from '../utils/problemRouter';
import type { AppRoute, ProblemFinderResponse } from '../types/commonly';

interface ResultsPageProps {
  query: string;
  result: ProblemFinderResponse | null;
  onBackHome: () => void;
  onOpenTool: (route: AppRoute, tab?: string, prefill?: Record<string, string>) => void;
}

const AVAILABLE_FALLBACK_TOOLS: Array<{ label: string; route: AppRoute; tab?: string }> = [
  { label: 'ScamCheck (SMS / WhatsApp warning check)', route: '/scam-check' },
  { label: 'Student Calculators (SGPA, CGPA, Target CGPA, %)', route: '/calculators', tab: 'target' },
  { label: 'Attendance 75% & Exam Countdown Planner', route: '/calculators', tab: 'attendance' },
  { label: 'Unit, Age, Date & Word Counter', route: '/calculators', tab: 'unit-age-date' },
  { label: 'Scholarship & Admission Document Checklist', route: '/calculators', tab: 'checklist' },
  { label: 'Scholarship Application Letter', route: '/forms', tab: 'scholarship' },
  { label: 'Upload & Fill a Blank PDF Form', route: '/forms', tab: 'upload' },
  { label: 'Image to PDF / Merge / Compress / Resize', route: '/tools', tab: 'image-to-pdf' },
  { label: 'Application, Cover Letter & Resume Builder', route: '/documents', tab: 'application' },
  { label: 'Complaint / Refund / Warranty Drafts', route: '/everyday-help', tab: 'complaint' },
  { label: 'Bill & Notice Explainer', route: '/everyday-help', tab: 'bill' },
];

export function ResultsPage({ query, result, onBackHome, onOpenTool }: ResultsPageProps) {
  const [followUpAnswers, setFollowUpAnswers] = useState<Record<string, string>>({});

  if (!result) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-neutral-200 p-8 text-center dark:border-neutral-800">
          <h1 className="text-2xl font-bold text-neutral-950 dark:text-white">
            No search submitted yet
          </h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            Describe your task on the home page so Commonly can route you to the right working tool.
          </p>
          <button
            type="button"
            onClick={onBackHome}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    );
  }

  const target = getToolEntry(result.tool);
  const hasFollowUps = result.followUps.length > 0;
  const activeStep = result.matched ? (hasFollowUps ? 2 : 3) : 1;

  const progressSteps = [
    { num: 1, label: 'Describe' },
    { num: 2, label: 'Understand' },
    { num: 3, label: 'Complete' },
    { num: 4, label: 'Review' },
  ];

  const handleContinue = (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    onOpenTool(target.route, target.tab, followUpAnswers);
  };

  return (
    <div className="animate-fade-up mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Home</span>
      </button>

      {/* Animated 4-step progress tracker */}
      <nav aria-label="Solution progress" className="mt-6">
        <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
          <div
            className="h-full bg-neutral-950 transition-all duration-500 ease-out dark:bg-white"
            style={{ width: `${(activeStep / 4) * 100}%` }}
          />
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {progressSteps.map((step) => {
            const completed = step.num < activeStep;
            const current = step.num === activeStep;
            return (
              <li
                key={step.num}
                aria-current={current ? 'step' : undefined}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors duration-300 ${
                  current
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : completed
                      ? 'border-neutral-400 bg-neutral-100 text-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400'
                }`}
              >
                {completed ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <span className="font-mono tabular-nums">0{step.num}.</span>
                )}
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Optional subtle note shown only if AI was unavailable */}
      {result.note && (
        <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{result.note}</span>
        </div>
      )}

      {/* Result Card */}
      <div className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 dark:border-neutral-800 dark:bg-[#121212]">
        <div className="space-y-2 border-b border-neutral-100 pb-6 dark:border-neutral-800">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Your request: &ldquo;{query}&rdquo; · {result.category}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            {result.title}
          </h1>
          <p className="text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-300">
            {result.summary}
          </p>
        </div>

        {target ? (
          <form onSubmit={handleContinue} className="mt-6 space-y-6">
            {hasFollowUps && (
              <div className="space-y-4">
                <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Quick details to pre-fill your workspace (optional)
                </p>
                {result.followUps.map((q) => (
                  <div key={q.id} className="space-y-1.5">
                    <label
                      htmlFor={`followup-${q.id}`}
                      className="block text-sm font-medium text-neutral-800 dark:text-neutral-200"
                    >
                      {q.question}
                    </label>
                    {q.type === 'select' && q.options && q.options.length > 0 ? (
                      <select
                        id={`followup-${q.id}`}
                        value={followUpAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setFollowUpAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
                      >
                        <option value="">Select an option...</option>
                        {q.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : q.type === 'textarea' ? (
                      <textarea
                        id={`followup-${q.id}`}
                        rows={3}
                        placeholder={q.placeholder}
                        value={followUpAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setFollowUpAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
                      />
                    ) : (
                      <input
                        id={`followup-${q.id}`}
                        type="text"
                        placeholder={q.placeholder}
                        value={followUpAnswers[q.id] ?? ''}
                        onChange={(e) =>
                          setFollowUpAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-white dark:focus:border-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="cartoon-pop inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:focus-visible:outline-white"
              >
                <span>{target.buttonLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="cartoon-pop min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
              >
                Try another request
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 space-y-5">
            <p className="text-sm font-semibold text-neutral-950 dark:text-white">
              What is currently available in Commonly:
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {AVAILABLE_FALLBACK_TOOLS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onOpenTool(item.route, item.tab)}
                  className="cartoon-card flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-neutral-200 px-4 py-3 text-left text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-white"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
