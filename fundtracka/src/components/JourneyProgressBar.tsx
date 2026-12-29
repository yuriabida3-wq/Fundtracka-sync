import { useEffect, useRef } from 'react';

/**
 * Ultra-lightweight scroll progress hairline rendered directly via a DOM ref
 * inside requestAnimationFrame so scrolling never triggers React re-renders.
 */
export function JourneyProgressBar({ resetKey }: { resetKey: string }) {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    let rafId = 0;

    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight);
      const progress = scrollable > 24 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [resetKey]);

  return <div ref={barRef} aria-hidden="true" className="ft-journey-bar no-print" />;
}
