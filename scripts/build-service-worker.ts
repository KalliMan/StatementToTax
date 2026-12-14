// Writes dist/sw.js, the service worker that lets the site work offline, after `vite build` and the prerender.
// Usage (part of `npm run build`): node scripts/build-service-worker.ts
// It lists every file in dist/ and fills them into scripts/service-worker.js. See docs/plans/step-10-safety-and-offline.md.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVersion, precacheUrls, renderServiceWorker } from './lib/precache.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const paths = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/'));
const urls = precacheUrls(paths);
const files = await Promise.all(
  urls.map(async (url) => ({ path: url, content: await readFile(join(dist, ...url.slice(1).split('/'))) })),
);
const template = await readFile(join(root, 'scripts', 'service-worker.js'), 'utf8');
await writeFile(join(dist, 'sw.js'), renderServiceWorker(template, buildVersion(files), urls));
const size = files.reduce((sum, file) => sum + file.content.length, 0);
console.log(`Wrote dist/sw.js: ${urls.length} files, ${(size / 1024 / 1024).toFixed(1)} MB for offline use`);
