import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hairline 2px scroll-progress rail anchored under the sticky header.
 * Uses GPU-composited transform: scaleX() so scrolling never triggers layout reflow.
 */
export function ScrollProgressRail() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - doc.clientHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      el.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] overflow-hidden print:hidden"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#E11D48] will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

interface CinematicRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

/**
 * Scroll-triggered compositor-only entrance (opacity + translateY).
 * Immediately visible under prefers-reduced-motion or if IntersectionObserver is absent.
 */
export function CinematicReveal({
  children,
  className = '',
  delayMs = 0,
}: CinematicRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return prefersReducedMotion() || typeof IntersectionObserver === 'undefined';
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: visible && delayMs ? `${delayMs}ms` : '0ms' }}
      className={`cinematic-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Updates --spot-x / --spot-y CSS vars for subtle cursor-tracking surface sheen.
 */
export function usePointerSpotlight() {
  const handlePointerMove = (e: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    e.currentTarget.style.setProperty('--spot-x', `${x.toFixed(2)}%`);
    e.currentTarget.style.setProperty('--spot-y', `${y.toFixed(2)}%`);
  };

  return { onMouseMove: handlePointerMove };
}
