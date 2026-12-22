import { useEffect } from 'react';

/**
 * Asks the browser to confirm before a refresh, a closed tab or a link away, because nothing is saved: the files
 * and answers live only in this page. The browser writes the question itself.
 */
export function useWarnBeforeLeave(hasWork: boolean): void {
  useEffect(() => {
    if (!hasWork) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true; // older browsers ask only when this is set
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasWork]);
}
