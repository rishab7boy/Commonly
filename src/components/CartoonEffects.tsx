import { useEffect, useState } from 'react';

interface Burst {
  id: number;
  x: number;
  y: number;
}

const SPARK_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Comic-book web-slinger click burst: shoots radiating silk web lines and
 * crimson/cobalt sparks wherever the user clicks. Respects prefers-reduced-motion.
 */
export function CartoonClickBurst() {
  const [bursts, setBursts] = useState<Burst[]>([]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.matches) return;

    let nextId = 1;
    const handlePointerDown = (e: PointerEvent) => {
      if (media.matches) return;
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT'
      ) {
        return;
      }
      const id = nextId++;
      setBursts((prev) => [...prev.slice(-5), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 480);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  if (bursts.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {bursts.map((burst) => (
        <div
          key={burst.id}
          style={{ left: burst.x, top: burst.y }}
          className="absolute -translate-x-1/2 -translate-y-1/2"
        >
          {/* Mini comic spider-web ring popping outward */}
          <svg
            viewBox="0 0 64 64"
            className="web-burst-ring h-14 w-14 -translate-x-1/2 -translate-y-1/2 text-neutral-950/75 dark:text-white/80"
            fill="none"
          >
            <path
              d="M32 4V60M4 32H60M12 12L52 52M52 12L12 52"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <polygon
              points="32,16 43,21 48,32 43,43 32,48 21,43 16,32 21,21"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
          {/* Crimson & cobalt hero sparks */}
          {SPARK_ANGLES.map((angle, i) => (
            <span
              key={angle}
              style={{
                ['--spark-angle' as string]: `${angle}deg`,
                ['--spark-dist' as string]: i % 2 === 0 ? '30px' : '21px',
              }}
              className={`cartoon-burst-spark absolute left-0 top-0 rounded-full ${
                i % 3 === 0
                  ? 'h-1.5 w-3 bg-[#E11D48]'
                  : i % 3 === 1
                    ? 'h-1.5 w-2.5 bg-[#2563EB]'
                    : 'h-1 w-2.5 bg-neutral-950 dark:bg-white'
              }`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Original comic-book web-slinger Leaf Buddy mascot derived from COMMONLY's leaf mark.
 * Wears a crimson & cobalt geometric web accent and angled comic eyes; thinks while searching.
 */
export function LeafMascot({ thinking = false }: { thinking?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="group/mascot relative inline-flex select-none items-center justify-center shrink-0"
    >
      {/* Comic silk strand above the mascot */}
      <span className="hidden sm:block absolute -top-16 left-1/2 h-16 w-[1.5px] -translate-x-1/2 bg-neutral-950/35 dark:bg-white/40" />

      {/* Floating comic thought / zap bubble while searching */}
      {thinking && (
        <div className="absolute -top-8 -right-8 flex items-center gap-1 rounded-full border-2 border-neutral-950 bg-white px-2.5 py-1 text-[10px] font-black tracking-wider text-[#E11D48] shadow-[3px_3px_0_#0A0A0A] dark:border-white dark:bg-[#0F172A] dark:text-[#FB7185] dark:shadow-[3px_3px_0_#2563EB]">
          <span>ZAP</span>
          <span className="cartoon-thought-dot h-1.5 w-1.5 rounded-full bg-[#E11D48]" />
          <span
            className="cartoon-thought-dot h-1.5 w-1.5 rounded-full bg-[#2563EB]"
            style={{ animationDelay: '150ms' }}
          />
        </div>
      )}

      <svg
        viewBox="0 0 92 92"
        className="cartoon-float-slow h-16 w-16 sm:h-24 sm:w-24 transition-transform duration-200 group-hover/mascot:scale-110 group-hover/mascot:-rotate-6"
      >
        {/* Subtle comic ground shadow */}
        <ellipse
          cx="46"
          cy="82"
          rx="18"
          ry="4.5"
          className="fill-[#1D4ED8]/20 dark:fill-[#E11D48]/25"
        />

        {/* Little hero boots */}
        <path
          d="M38 69 L36 77 M33 78 H40"
          stroke="#E11D48"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M54 69 L56 77 M52 78 H59"
          stroke="#E11D48"
          strokeWidth="3.6"
          strokeLinecap="round"
        />

        {/* Waving left arm shooting a tiny silk streak */}
        <g className="cartoon-wave origin-[24px_50px]">
          <path
            d="M24 50 C16 46, 13 38, 16 32"
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <circle cx="16" cy="31" r="3.4" fill="#E11D48" className="stroke-neutral-950 dark:stroke-white" strokeWidth="1.4" />
          <path
            d="M13 28 L4 18"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="2 2.5"
            className="text-neutral-950/60 dark:text-white/70"
          />
        </g>

        {/* Right arm */}
        <path
          d={thinking ? 'M66 50 C73 45, 71 36, 65 35' : 'M66 50 C73 52, 75 58, 70 62'}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="3.6"
          strokeLinecap="round"
        />

        {/* Leaf body styled in crisp crimson comic ink */}
        <path
          d="M22 62 C22 36, 39 17, 72 17 C72 46, 54 68, 32 68 C27 68, 24 66, 22 62 Z"
          fill="#E11D48"
          className="stroke-neutral-950 dark:stroke-white"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />

        {/* Subtle geometric web pattern across the leaf body */}
        <g stroke="#0A0A0A" strokeWidth="1.2" opacity="0.45" fill="none">
          <path d="M47 41 L28 32" />
          <path d="M47 41 L46 21" />
          <path d="M47 41 L68 24" />
          <path d="M47 41 L64 52" />
          <path d="M47 41 L32 61" />
          <path d="M35 35 Q45 30 56 32" />
          <path d="M38 48 Q48 53 58 46" />
        </g>

        {/* Cobalt blue comic shoulder trim */}
        <path
          d="M25 60 C32 57, 45 58, 54 61 C47 66, 38 68, 32 68 C27 68, 25 65, 25 60 Z"
          fill="#1D4ED8"
          opacity="0.92"
        />

        {/* Classic angled white comic hero eyes */}
        <g className="cartoon-blink origin-[47px_42px]">
          <path
            d={
              thinking
                ? 'M34 39 C36 33, 44 34, 45 41 C41 43, 35 43, 34 39 Z'
                : 'M33 38 C36 32, 44 35, 45 42 C39 44, 34 42, 33 38 Z'
            }
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d={
              thinking
                ? 'M60 39 C58 33, 50 34, 49 41 C53 43, 59 43, 60 39 Z'
                : 'M61 38 C58 32, 50 35, 49 42 C55 44, 60 42, 61 38 Z'
            }
            fill="#FFFFFF"
            stroke="#0A0A0A"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>

        {/* Comic sparkle near tip */}
        <path
          d="M77 11 L78.8 15 L83 16.5 L78.8 18 L77 22 L75.2 18 L71 16.5 L75.2 15 Z"
          className="cartoon-twinkle fill-[#2563EB] dark:fill-[#60A5FA]"
        />
      </svg>
    </div>
  );
}

/**
 * Crisp comic-book spider-web corners, halftone dots, and hanging web charm
 * placed around the Home hero margins. Strictly non-interactive.
 */
export function HeroCartoonDoodles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Top-left comic spider-web corner */}
      <svg
        viewBox="0 0 220 220"
        className="absolute -top-2 -left-2 h-44 w-44 sm:h-56 sm:w-56 text-neutral-950/15 dark:text-white/15"
        fill="none"
      >
        <path d="M0 0 L220 0 M0 0 L205 76 M0 0 L160 155 M0 0 L84 205 M0 0 L0 220" stroke="currentColor" strokeWidth="1.6" />
        <path d="M48 0 Q42 18 32 31 Q18 42 0 48" stroke="currentColor" strokeWidth="1.5" />
        <path d="M96 0 Q86 35 66 64 Q38 86 0 96" stroke="currentColor" strokeWidth="1.5" />
        <path d="M148 0 Q135 52 102 98 Q56 135 0 148" stroke="currentColor" strokeWidth="1.5" />
        <path d="M200 0 Q180 70 138 134 Q75 180 0 200" stroke="currentColor" strokeWidth="1.4" />
      </svg>

      {/* Top-right comic spider-web corner */}
      <svg
        viewBox="0 0 220 220"
        className="absolute -top-2 -right-2 h-44 w-44 sm:h-56 sm:w-56 -scale-x-100 text-[#E11D48]/22 dark:text-[#FB7185]/22"
        fill="none"
      >
        <path d="M0 0 L220 0 M0 0 L205 76 M0 0 L160 155 M0 0 L84 205 M0 0 L0 220" stroke="currentColor" strokeWidth="1.6" />
        <path d="M48 0 Q42 18 32 31 Q18 42 0 48" stroke="currentColor" strokeWidth="1.5" />
        <path d="M96 0 Q86 35 66 64 Q38 86 0 96" stroke="currentColor" strokeWidth="1.5" />
        <path d="M148 0 Q135 52 102 98 Q56 135 0 148" stroke="currentColor" strokeWidth="1.5" />
        <path d="M200 0 Q180 70 138 134 Q75 180 0 200" stroke="currentColor" strokeWidth="1.4" />
      </svg>

      {/* Subtle comic halftone dot cluster — bottom right */}
      <svg
        viewBox="0 0 160 120"
        className="hidden sm:block absolute bottom-4 right-2 h-28 w-40 text-[#2563EB]/20 dark:text-[#60A5FA]/20"
        fill="currentColor"
      >
        <pattern id="comic-halftone" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="2.2" />
        </pattern>
        <rect width="160" height="120" fill="url(#comic-halftone)" />
      </svg>

      {/* Tiny geometric swinging spider icon on left silk line */}
      <div className="cartoon-float-slow hidden md:flex flex-col items-center absolute top-0 left-24">
        <span className="h-24 w-[1.5px] bg-neutral-950/30 dark:bg-white/35" />
        <svg viewBox="0 0 36 36" className="h-7 w-7 text-neutral-950 dark:text-white" fill="currentColor">
          <ellipse cx="18" cy="20" rx="5.5" ry="7" fill="#E11D48" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="18" cy="12" r="3.5" />
          <path d="M13 15 L6 9 M13 18 L4 17 M13 21 L5 24 M14 24 L8 31" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M23 15 L30 9 M23 18 L32 17 M23 21 L31 24 M22 24 L28 31" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </svg>
      </div>

      {/* Comic action sparkle accents */}
      <svg
        viewBox="0 0 32 32"
        className="cartoon-twinkle hidden sm:block absolute bottom-20 left-8 h-6 w-6 text-[#E11D48]/65 dark:text-[#FB7185]/65"
        fill="currentColor"
      >
        <path d="M16 2 L19 13 L30 16 L19 19 L16 30 L13 19 L2 16 L13 13 Z" />
      </svg>
    </div>
  );
}
