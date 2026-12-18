import { useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Info } from 'lucide-react';
import type { AppRoute, ProblemFinderResponse, ValidToolId } from '../types/commonly';

interface ResultsPageProps {
  query: string;
  result: ProblemFinderResponse | null;
  onBackHome: () => void;
  onOpenTool: (route: AppRoute, tab?: string, prefill?: Record<string, string>) => void;
}

const TOOL_TARGET_MAP: Record<Exclude<ValidToolId, 'none'>, { route: AppRoute; tab?: string; buttonLabel: string }> = {
  'form-scholarship': {
    route: '/forms',
    tab: 'scholarship',
    buttonLabel: 'Open Scholarship Application Letter',
  },
  'form-pdf-upload': {
    route: '/forms',
    tab: 'upload',
    buttonLabel: 'Open Upload Blank PDF',
  },
  'tool-image-to-pdf': {
    route: '/tools',
    tab: 'image-to-pdf',
    buttonLabel: 'Open Image to PDF',
  },
  'tool-pdf-merge': {
    route: '/tools',
    tab: 'pdf-merge',
    buttonLabel: 'Open PDF Merge',
  },
  'tool-pdf-compress': {
    route: '/tools',
    tab: 'pdf-compress',
    buttonLabel: 'Open PDF Compress',
  },
  'tool-image-resize': {
    route: '/tools',
    tab: 'image-resize',
    buttonLabel: 'Open Image Resize',
  },
  'doc-application-letter': {
    route: '/documents',
    tab: 'application',
    buttonLabel: 'Open Application Letter Builder',
  },
  'doc-cover-letter': {
    route: '/documents',
    tab: 'cover',
    buttonLabel: 'Open Cover Letter Builder',
  },
  'doc-resume': {
    route: '/documents',
    tab: 'resume',
    buttonLabel: 'Open Resume Builder',
  },
  'help-complaint-letter': {
    route: '/everyday-help',
    tab: 'complaint',
    buttonLabel: 'Open Complaint & Refund Drafts',
  },
  'help-bill-explainer': {
    route: '/everyday-help',
    tab: 'bill',
    buttonLabel: 'Open Bill & Notice Explainer',
  },
};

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

  const target = result.tool !== 'none' ? TOOL_TARGET_MAP[result.tool] : null;
  const hasFollowUps = result.followUps.length > 0;
  const activeStep = result.matched ? (hasFollowUps ? 2 : 3) : 1;

  const progressSteps = [
    { num: 1, label: 'Describe' },
    { num: 2, label: 'Follow-ups' },
    { num: 3, label: 'Complete' },
    { num: 4, label: 'Review & Export' },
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

      {/* 4-step progress indicator */}
      <nav aria-label="Solution progress" className="mt-6">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {progressSteps.map((step) => {
            const doneOrCurrent = step.num <= activeStep;
            return (
              <li
                key={step.num}
                className={`rounded-xl border px-3 py-2.5 text-xs font-medium ${
                  doneOrCurrent
                    ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-500 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-400'
                }`}
              >
                <span className="font-mono tabular-nums mr-1.5">0{step.num}.</span>
                {step.label}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Routing mode notice */}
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
              >
                <span>{target.buttonLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[44px] rounded-xl border border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-800 hover:border-neutral-950 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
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
              {[
                { label: 'Scholarship application letter', route: '/forms' as AppRoute, tab: 'scholarship' },
                { label: 'Upload & fill a blank PDF', route: '/forms' as AppRoute, tab: 'upload' },
                { label: 'Image to PDF / Merge / Compress / Resize', route: '/tools' as AppRoute, tab: 'image-to-pdf' },
                { label: 'Application, Cover Letter & Resume Builder', route: '/documents' as AppRoute, tab: 'application' },
                { label: 'Complaint / Refund / Warranty Drafts', route: '/everyday-help' as AppRoute, tab: 'complaint' },
                { label: 'Bill & Notice Explainer', route: '/everyday-help' as AppRoute, tab: 'bill' },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onOpenTool(item.route, item.tab)}
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 text-left text-sm font-medium text-neutral-900 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-100 dark:hover:border-white"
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
