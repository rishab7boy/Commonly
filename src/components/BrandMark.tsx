export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="shrink-0 rounded-[8px] dark:ring-1 dark:ring-neutral-700"
    >
      <rect width="48" height="48" rx="13" fill="#0A0A0A" />
      <path
        d="M13 32c0-11 7.5-19 22-19 0 12.5-7.5 21-18 21-2.2 0-3.2-.9-4-2z"
        fill="#fff"
      />
      <path
        d="M17.5 31c3.8-6.2 8.7-10.5 14-13.2"
        stroke="#0A0A0A"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}
