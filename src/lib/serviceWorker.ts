/**
 * Registers the service worker (dist/sw.js, built by scripts/build-service-worker.ts) that keeps a copy of the site
 * in the browser so it also works without internet. Only in production builds: the dev server has no sw.js.
 * Failures are ignored on purpose: the site works the same without the worker, only not offline.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
