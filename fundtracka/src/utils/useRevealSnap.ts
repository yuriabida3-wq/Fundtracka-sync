import { useEffect, type RefObject } from 'react';

const REVEAL_SELECTOR = '[data-reveal]';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function snapIn(el: HTMLElement, animate: boolean) {
  el.classList.remove('ft-reveal-armed');
  if (animate) {
    el.classList.add('ft-reveal-animated');
  }
  el.classList.add('is-inview');
}

/**
 * Zero-delay GPU-composited scroll reveal hook.
 * Elements stay visible by default for instant first paint & crawlers.
 * Below-the-fold elements arm at opacity: 0 and snap visibly into place
 * with zero delay once they enter the bottom 10% of the viewport.
 */
export function useRevealSnap(
  scopeRef: RefObject<HTMLElement | null>,
  deps: ReadonlyArray<unknown> = []
): void {
  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope) return;

    const nodes = Array.from(scope.querySelectorAll<HTMLElement>(REVEAL_SELECTOR)).filter(
      (el) => !el.classList.contains('is-inview')
    );
    if (nodes.length === 0) return;

    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      for (const el of nodes) snapIn(el, false);
      return;
    }

    const pending = new Set<HTMLElement>();

    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            snapIn(el, true);
            pending.delete(el);
            obs.unobserve(el);
          }
        }
      },
      {
        root: null,
        // Fire once the element enters clearly inside the visible viewport
        rootMargin: '0px 0px -10% 0px',
        threshold: 0.02,
      }
    );

    const vh = window.innerHeight || 900;
    const initialVisibleLine = vh * 0.96;

    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.top <= initialVisibleLine) {
        // Already on screen at load: show immediately with zero hang
        snapIn(el, false);
      } else {
        el.classList.add('ft-reveal-armed');
        pending.add(el);
        observer.observe(el);
      }
    }

    // Passive scroll sweep: triggers snap on fast jumps, anchor links, or bottom-of-page
    let rafId = 0;
    const sweepVisible = () => {
      if (rafId || pending.size === 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const currVh = window.innerHeight || 900;
        const triggerY = currVh * 0.9;
        const atBottom = window.scrollY + currVh >= document.documentElement.scrollHeight - 24;
        for (const el of Array.from(pending)) {
          const rect = el.getBoundingClientRect();
          if (rect.bottom < 0) {
            // Completely scrolled past (e.g. deep anchor jump)
            snapIn(el, false);
            observer.unobserve(el);
            pending.delete(el);
          } else if (rect.top <= triggerY || (atBottom && rect.top < currVh)) {
            snapIn(el, true);
            observer.unobserve(el);
            pending.delete(el);
          }
        }
        if (pending.size === 0) {
          window.removeEventListener('scroll', sweepVisible);
        }
      });
    };

    if (pending.size > 0) {
      window.addEventListener('scroll', sweepVisible, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', sweepVisible);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
