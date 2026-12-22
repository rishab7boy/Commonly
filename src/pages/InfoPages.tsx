import { useState, type FormEvent } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AppRoute } from '../types/commonly';

export function AboutPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  return (
    <article className="animate-fade-up mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          ABOUT COMMONLY
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Solutions built for everyone. Made for everyday life.
        </h1>
      </div>

      <div className="space-y-5 text-base leading-relaxed text-neutral-700 dark:text-neutral-300">
        <p>
          Everyday paperwork should not require guesswork. Whether someone is preparing a scholarship application letter, filling a blank PDF form, converting scanned images into a single PDF, or understanding a confusing utility bill, Commonly organizes the task into calm, clear steps.
        </p>
        <p>
          Commonly is designed around honesty and restraint: we only list tools that actually work end-to-end, label unbuilt items as coming soon, and clearly separate Commonly-prepared drafts from official portals or authorities.
        </p>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 space-y-3 dark:border-neutral-800 dark:bg-[#121212]">
        <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
          What Commonly focuses on
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
          <li>Guided forms with field-by-field plain-language help and input validation.</li>
          <li>Client-side PDF and image tools that run directly in your browser.</li>
          <li>Clean A4 letters and resumes exported locally without server storage.</li>
          <li>Everyday help drafts and bill explanations with clear non-advisory boundaries.</li>
        </ul>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onNavigate('/forms')}
          className="min-h-[44px] rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
        >
          Open Form Assistant
        </button>
        <a
          href="https://www.linkedin.com/company/commonly1/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-400 active:border-[#2563EB] focus:border-[#2563EB] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-neutral-600 dark:active:border-[#60A5FA] dark:focus:border-[#60A5FA] dark:focus-visible:border-[#60A5FA]"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 fill-current shrink-0"
            aria-hidden="true"
          >
            <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
          </svg>
          <span>LinkedIn</span>
        </a>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="min-h-[44px] rounded-xl border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-800 dark:border-neutral-700 dark:text-neutral-200"
        >
          Back to Home
        </button>
      </div>
    </article>
  );
}

export function PrivacyPage() {
  return (
    <article className="animate-fade-up mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          PRIVACY
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Your information stays in your control
        </h1>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-neutral-700 sm:text-base dark:text-neutral-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            1. Browser-memory-only answers
          </h2>
          <p>
            Form entries, letters, and resume details stay in your browser&apos;s active memory only. Refreshing the page or clicking &ldquo;Delete my answers&rdquo; removes them immediately. Commonly does not store your form answers in a database or log them on the server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            2. Local file processing
          </h2>
          <p>
            Image to PDF, PDF Merge, PDF Compress, Image Resize, and PDF AcroForm filling all execute locally inside your browser. Your files are not uploaded to any server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            3. Optional AI assistance
          </h2>
          <p>
            When you use Problem Finder, PDF field explanations, or Bill Explainer and AI routing is configured on the server, only the necessary text (your search query, PDF field names without your values, or the pasted bill snippet) is sent to the Gemini API with server-side retention disabled (`store: false`). If AI is not configured, Commonly falls back to local keyword matching.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            4. No sensitive credentials
          </h2>
          <p>
            Commonly never asks for passwords, OTPs, PINs, or payment card details. Please do not type or paste sensitive credentials into any field.
          </p>
        </section>
      </div>
    </article>
  );
}

export function TermsPage() {
  return (
    <article className="animate-fade-up mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          TERMS OF USE
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Clear expectations and responsibilities
        </h1>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-neutral-700 sm:text-base dark:text-neutral-300">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            1. Preparation and guidance only
          </h2>
          <p>
            Commonly helps you understand everyday tasks and prepare letters, resumes, and PDFs. Commonly is not an official government portal, educational institution, or legal/financial advisor, and does not submit applications on your behalf.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            2. Review before official use
          </h2>
          <p>
            You are responsible for checking every generated document against the relevant authority&apos;s current official notice, deadline, and formatting requirements before downloading or submitting.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
            3. Final authority
          </h2>
          <p>
            Final submission, verification, and approval always remain subject to the relevant institution, portal, or issuing authority.
          </p>
        </section>
      </div>
    </article>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('Feedback or suggestion');
  const [message, setMessage] = useState('');
  const [prepared, setPrepared] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePrepare = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || message.trim().length < 10) {
      setError('Please enter your name (2+ characters) and a message (10+ characters).');
      return;
    }
    setError(null);
    setPrepared(`Topic: ${topic}\nFrom: ${name.trim()}\n\n${message.trim()}`);
  };

  const handleCopy = async () => {
    if (!prepared) return;
    await navigator.clipboard.writeText(prepared);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <article className="animate-fade-up mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold tracking-wider text-neutral-500 dark:text-neutral-400">
          CONTACT
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl dark:text-white">
          Reach out or report an outdated link
        </h1>
        <p className="text-base text-neutral-600 dark:text-neutral-400">
          Commonly runs without user accounts or server-side message storage. Format your note below so you can copy it into your preferred email client or reach us on LinkedIn.
        </p>
        <div className="pt-1">
          <a
            href="https://www.linkedin.com/company/commonly1/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Visit COMMONLY on LinkedIn (opens in a new tab)"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-900 transition-colors hover:border-neutral-400 active:border-[#2563EB] focus:border-[#2563EB] focus-visible:border-[#2563EB] focus-visible:outline-none dark:border-neutral-800 dark:bg-[#121212] dark:text-neutral-100 dark:hover:border-neutral-600 dark:active:border-[#60A5FA] dark:focus:border-[#60A5FA] dark:focus-visible:border-[#60A5FA]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 fill-current shrink-0"
              aria-hidden="true"
            >
              <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
            </svg>
            <span>Connect on LinkedIn</span>
          </a>
        </div>
      </div>

      <form
        onSubmit={handlePrepare}
        className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="contact-name" className="block text-sm font-medium">
              Your name
            </label>
            <input
              id="contact-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="contact-topic" className="block text-sm font-medium">
              Topic
            </label>
            <select
              id="contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-neutral-300 bg-white px-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
            >
              <option>Feedback or suggestion</option>
              <option>Report an outdated official link</option>
              <option>Request a new guided form</option>
              <option>Bug report</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="contact-message" className="block text-sm font-medium">
            Message
          </label>
          <textarea
            id="contact-message"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your feedback, broken link, or requested form..."
            className="w-full rounded-xl border border-neutral-300 bg-white p-3.5 text-sm dark:border-neutral-700 dark:bg-[#0A0A0A]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-neutral-950 dark:text-white">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="min-h-[44px] rounded-xl bg-neutral-950 px-5 py-2.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-950"
        >
          Format message
        </button>
      </form>

      {prepared && (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-6 space-y-4 dark:border-neutral-800 dark:bg-[#121212]">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Formatted note (copy to send — Commonly does not transmit messages silently)
          </p>
          <pre className="whitespace-pre-wrap font-sans text-sm text-neutral-900 dark:text-neutral-100">
            {prepared}
          </pre>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-950 px-4 py-2 text-sm font-medium text-neutral-950 dark:border-white dark:text-white"
          >
            {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            <span>{copied ? 'Copied to clipboard' : 'Copy formatted note'}</span>
          </button>
        </div>
      )}
    </article>
  );
}
