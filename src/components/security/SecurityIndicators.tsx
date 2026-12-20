export function SeverityTag({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const styles =
    s === 'critical'
      ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300'
      : s === 'high'
        ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-800/70 dark:bg-orange-950/60 dark:text-orange-300'
        : s === 'medium'
          ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
          : 'border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300';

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
      ? 'In Progress'
      : s === 'accepted_risk'
        ? 'Accepted Risk'
        : s.charAt(0).toUpperCase() + s.slice(1);

  const styles =
    s === 'resolved' || s === 'completed'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
      : s === 'in_progress' || s === 'running'
        ? 'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300'
        : s === 'failed'
          ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
          : s === 'accepted_risk'
            ? 'border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-800/70 dark:bg-purple-950/50 dark:text-purple-300'
            : 'border-neutral-300 bg-neutral-50 text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200';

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
    <span className="inline-block rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-300 whitespace-nowrap">
      DEMO
    </span>
  );
}
