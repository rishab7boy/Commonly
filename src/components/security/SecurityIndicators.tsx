export function SeverityTag({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const styles =
    s === 'critical'
      ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-200'
      : s === 'high'
        ? 'border-orange-300 bg-orange-50 text-orange-900 dark:border-orange-800/80 dark:bg-orange-950/60 dark:text-orange-200'
        : s === 'medium'
          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
          : 'border-neutral-300 bg-neutral-100 text-neutral-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200';

  return (
    <span
      className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${styles}`}
    >
      {severity}
    </span>
  );
}

export function StatusTag({ status }: { status: string }) {
  const s = status.toLowerCase();
  const label =
    s === 'in_progress'
      ? 'In progress'
      : s === 'accepted_risk'
        ? 'Accepted risk'
        : s === 'needs_review'
          ? 'Needs human review'
          : s === 'not_started'
            ? 'Not started'
            : s === 'evidence_attached'
              ? 'Evidence attached'
              : s === 'ready_for_review'
                ? 'Ready for review'
                : s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');

  const styles =
    s === 'verified' || s === 'resolved' || s === 'completed' || s === 'approved' || s === 'ready_for_review'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200'
      : s === 'fixed' || s === 'evidence_attached' || s === 'matched'
        ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-400 dark:bg-neutral-800 dark:text-white'
        : s === 'in_progress' || s === 'running'
          ? 'border-neutral-400 bg-neutral-50 text-neutral-900 dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100'
          : s === 'failed' || s === 'overdue'
            ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-800/80 dark:bg-red-950/50 dark:text-red-200'
            : s === 'accepted_risk' || s === 'needs_review'
              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200'
              : 'border-neutral-300 bg-white text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200';

  return (
    <span
      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles}`}
    >
      {label}
    </span>
  );
}

export function DemoDataMarker({ isDemo }: { isDemo: boolean }) {
  if (!isDemo) return null;
  return (
    <span className="inline-block rounded-md border border-neutral-900 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-900 dark:border-neutral-500 dark:bg-neutral-800 dark:text-neutral-100 whitespace-nowrap">
      Sample data
    </span>
  );
}

export function ComingSoonBadge({ label = 'Coming soon' }: { label?: string }) {
  return (
    <span className="inline-block rounded-md border border-neutral-300 bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 whitespace-nowrap">
      {label}
    </span>
  );
}

export function OverdueBadge({ dueDate, status }: { dueDate: string | null; status: string }) {
  if (!dueDate || status === 'fixed' || status === 'verified' || status === 'resolved' || status === 'accepted_risk') {
    return null;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (dueDate >= today) return null;
  return (
    <span className="inline-block rounded-md border border-red-400 bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-red-900 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200 whitespace-nowrap">
      Overdue
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const labels: Record<string, string> = {
    admin: 'Admin',
    security_lead: 'Security Lead',
    engineer: 'Engineer',
    developer: 'Engineer',
    viewer: 'Viewer',
  };
  return (
    <span className="inline-block rounded-md border border-neutral-300 bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap">
      {labels[role] || 'Engineer'}
    </span>
  );
}
