import { createHash } from 'node:crypto';

/** Files in dist/ that the service worker does not download for offline use. */
const SKIPPED = [
  /^sw\.js$/, // the worker itself: the browser fetches it on its own
  /\.map$/,
  /^CNAME$/,
  /^\.nojekyll$/,
  /^robots\.txt$/,
  /^sitemap\.xml$/,
  /^og-image\.png$/, // link previews only, never shown on a page
];

/**
 * The URLs the service worker downloads when it installs, from the paths of the files in dist/ (relative, with
 * forward slashes). Sorted, so the generated sw.js is the same for the same build.
 */
export function precacheUrls(paths: readonly string[]): string[] {
  return paths
    .filter((path) => !SKIPPED.some((pattern) => pattern.test(path)))
    .map((path) => `/${path}`)
    .sort();
}

/** A short version of the build: changes whenever any precached file's path or content changes. */
export function buildVersion(files: readonly { path: string; content: Uint8Array }[]): string {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(file.path);
    hash.update('\0');
    hash.update(file.content);
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

/** Fills the worker template's two placeholders. Throws if the template does not have exactly one of each. */
export function renderServiceWorker(template: string, version: string, urls: readonly string[]): string {
  for (const placeholder of ['__VERSION__', '__PRECACHE_URLS__']) {
    if (template.split(placeholder).length !== 2)
      throw new Error(`The template must contain ${placeholder} once.`);
  }
  return template.replace('__VERSION__', version).replace('__PRECACHE_URLS__', JSON.stringify(urls, null, 2));
}
