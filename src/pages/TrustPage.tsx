import { Lock, ShieldCheck, Server, EyeOff, FileCheck2 } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import type { AppRoute } from '../types/commonly';

export function TrustPage({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const controls = [
    {
      icon: Lock,
      title: 'Authentication & Server-Side Access Control',
      body: 'Protected workspace API routes verify Firebase ID tokens on the server and check organisation membership and role (Admin, Security Lead, Engineer, Viewer). Viewers are blocked from every write endpoint server-side, not only hidden in the interface.',
    },
    {
      icon: EyeOff,
      title: 'Secret Redaction & Env-Only Keys',
      body: 'API keys and server credentials live only in runtime environment variables. Matched secrets in live or uploaded scans are replaced completely with [REDACTED] — zero characters of any raw secret are stored, logged, emailed, or sent to AI.',
    },
    {
      icon: Server,
      title: 'Database & Query Safety',
      body: 'Workspace records are stored in PostgreSQL using parameterised Drizzle ORM queries scoped by organisation ID on every query. Raw SQL concatenation is not used in application routes.',
    },
    {
      icon: ShieldCheck,
      title: 'Transport, Headers & Fair-Use Rate Limiting',
      body: 'Responses include Content-Security-Policy, X-Content-Type-Options: nosniff, Referrer-Policy, Permissions-Policy, and Strict-Transport-Security in production. Scan and AI endpoints enforce per-user/org fair-use limits plus a global daily AI cap.',
    },
    {
      icon: FileCheck2,
      title: 'Honest AI & Audit Trail',
      body: 'AI requests execute server-side only with interaction storage disabled. Questionnaire auto-fill cites exact Answer Library sources and leaves low-confidence questions blank for human review. State-changing workspace actions append to an immutable audit log exportable as CSV.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-10">
      <div className="space-y-4">
        <div className="flex items-center gap-2.5">
          <BrandMark size={26} />
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-neutral-600 dark:text-neutral-400">
            Security & Trust
          </span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-neutral-950 dark:text-white sm:text-4xl">
          How Commonly protects workspace data
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-neutral-700 dark:text-neutral-300">
          This page lists only the security controls actually implemented in Commonly right now. We do not publish fake badges, unverified certifications, or placeholder promises.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {controls.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="rounded-xl border border-neutral-200 bg-white p-6 space-y-2.5 dark:border-neutral-800 dark:bg-[#111111]"
            >
              <Icon className="h-5 w-5 text-neutral-950 dark:text-white" />
              <h2 className="text-base font-bold text-neutral-950 dark:text-white">{item.title}</h2>
              <p className="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{item.body}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-neutral-300 bg-[#F7F7F5] p-6 space-y-2 text-sm dark:border-neutral-700 dark:bg-[#141414]">
        <h2 className="font-bold text-neutral-950 dark:text-white">What is NOT yet implemented</h2>
        <p className="text-neutral-700 dark:text-neutral-300">
          Commonly is not independently audited for SOC 2 or ISO 27001 certification. Automated email delivery, Slack webhook delivery, and direct Jira/GitHub OAuth ticket sync are currently marked <strong>Coming soon</strong> inside the app.
        </p>
        <p className="pt-2 text-xs text-neutral-600 dark:text-neutral-400">
          Questions or vulnerability reports:{' '}
          <a href="mailto:connectcommonly@gmail.com" className="font-semibold underline underline-offset-2">
            connectcommonly@gmail.com
          </a>
        </p>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('/security')}
        className="rounded-lg bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950"
      >
        Open Security Workspace
      </button>
    </div>
  );
}
