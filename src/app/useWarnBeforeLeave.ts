import { useEffect } from 'react';

/**
 * Asks the browser to confirm before a refresh, a closed tab or a link away, because the files, the manual
 * entries and the results live only in this page (only the answers of the check step survive a reload). The browser writes the question itself.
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
