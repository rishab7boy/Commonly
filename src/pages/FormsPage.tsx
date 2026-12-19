import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, ShieldAlert } from 'lucide-react';
import { FORM_CATEGORIES, FORM_LIBRARY } from '../data/forms';
import type { FormCategory, TypedFormDefinition } from '../types/commonly';
import { ScholarshipWorkflow } from '../components/ScholarshipWorkflow';
import { UploadPdfWorkflow } from '../components/UploadPdfWorkflow';
import { FormAutoFillAssistant } from '../components/FormAutoFillAssistant';

interface FormsPageProps {
  initialTab?: string;
  prefill?: Record<string, string>;
  onOpenDocuments: () => void;
}

export function FormsPage({ initialTab, prefill, onOpenDocuments }: FormsPageProps) {
  const [mode, setMode] = useState<'assistant' | 'library' | 'upload'>(() =>
    initialTab === 'upload' ? 'upload' : initialTab === 'assistant' ? 'assistant' : 'library'
  );
  const [selectedCategory, setSelectedCategory] = useState<'All' | FormCategory>('All');
  const [activeForm, setActiveForm] = useState<TypedFormDefinition | null>(() =>
    initialTab === 'scholarship'
      ? FORM_LIBRARY.find((f) => f.id === 'scholarship-application-letter') ?? null
      : null
  );

  useEffect(() => {
    if (initialTab === 'upload') {
      setMode('upload');
      setActiveForm(null);
    } else if (initialTab === 'assistant') {
      setMode('assistant');
      setActiveForm(null);
    } else if (initialTab === 'scholarship') {
      setMode('library');
      setActiveForm(FORM_LIBRARY.find((f) => f.id === 'scholarship-application-letter') ?? null);
    }
  }, [initialTab]);

  const filteredForms =
    selectedCategory === 'All'
      ? FORM_LIBRARY
      : FORM_LIBRARY.filter((f) => f.category === selectedCategory);

  return (
    <div className="animate-fade-up mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="max-w-3xl space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          Smart Form Assistant
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Understand and complete forms step by step
        </h1>
        <p className="text-base text-neutral-600 dark:text-neutral-300">
          Use the Auto-Fill Assistant to draft form answers on your behalf, pick a guided form, or upload a blank fillable PDF.
        </p>
      </div>

      {/* Visible Trust & Security Notice */}
      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-800 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-200">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-neutral-950 dark:text-white" aria-hidden="true" />
        <p>
          <strong>Your privacy stays protected:</strong> Commonly never asks for passwords, OTPs, PINs, or card details. Your answers remain in your browser and sensitive fields are always kept blank.
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <div className="mt-8 flex flex-wrap gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <button
          type="button"
          onClick={() => {
            setMode('assistant');
            setActiveForm(null);
          }}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'assistant'
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
              : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
          }`}
        >
          Auto-Fill Assistant
        </button>
        <button
          type="button"
          onClick={() => setMode('library')}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'library'
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
              : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
          }`}
        >
          Guided Form Library
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('upload');
            setActiveForm(null);
          }}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
            mode === 'upload'
              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
              : 'border border-neutral-200 text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:text-neutral-300 dark:hover:border-white'
          }`}
        >
          Upload Blank PDF
        </button>
      </div>

      <div className="mt-8">
        {mode === 'assistant' ? (
          <FormAutoFillAssistant />
        ) : mode === 'upload' ? (
          <UploadPdfWorkflow onSwitchToManualLetter={onOpenDocuments} />
        ) : activeForm ? (
          <ScholarshipWorkflow
            form={activeForm}
            initialPrefill={prefill}
            onBackToLibrary={() => setActiveForm(null)}
          />
        ) : (
          <div className="space-y-6">
            {/* Category Filters */}
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter forms by category">
              {FORM_CATEGORIES.map((category) => {
                const selected = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-300 dark:hover:border-white'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Form Cards */}
            <div className="grid gap-5 md:grid-cols-2">
              {filteredForms.map((item) => {
                const isWorking = item.status === 'working';
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#121212]"
                  >
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                        {item.category} · {isWorking ? 'Available now' : 'Coming soon'} · Reviewed{' '}
                        <span className="font-mono tabular-nums">{item.reviewedOn}</span>
                      </p>
                      <h2 className="text-xl font-bold text-neutral-950 dark:text-white">
                        {item.title}
                      </h2>
                      <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        {item.formatNote}
                      </p>
                      <p className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {item.purpose}
                      </p>
                      <div className="space-y-1 pt-2 text-xs text-neutral-600 dark:text-neutral-400">
                        <p>
                          <strong className="text-neutral-900 dark:text-neutral-200">Authority:</strong>{' '}
                          {item.authority}
                        </p>
                        <p>
                          <strong className="text-neutral-900 dark:text-neutral-200">Official site:</strong>{' '}
                          <a
                            href={item.officialUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 underline hover:text-neutral-950 dark:hover:text-white"
                          >
                            <span>{item.officialLabel}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </p>
                      </div>
                    </div>

                    <div className="mt-6">
                      {isWorking ? (
                        <button
                          type="button"
                          onClick={() => setActiveForm(item)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                        >
                          <span>Start guided form</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] cursor-not-allowed rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-medium text-neutral-400 dark:border-neutral-800 dark:text-neutral-500"
                        >
                          Coming soon
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
