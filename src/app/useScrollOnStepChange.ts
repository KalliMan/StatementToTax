import { useEffect, useRef } from 'react';

/**
 * When the step changes while the step tabs are scrolled out of view (for example after "Напред" at the bottom
 * of a long page), scroll back to the top, so every step starts at the same place.
 */
export function useScrollOnStepChange(step: number): void {
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    const nav = document.querySelector('.step-nav');
    if (nav && nav.getBoundingClientRect().top < 0) window.scrollTo({ top: 0 });
  }, [step]);
}
