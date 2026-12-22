// Writes the app's start page as static HTML into dist/index.html (Bulgarian) and dist/en/index.html (English), after `vite build`.
// Usage (part of `npm run build`): node scripts/prerender.ts
// Search engines that do not run JavaScript, and link previews, otherwise see only an empty <div id="root">.
// The start page needs no user data, so the prerendered HTML is the same for everyone.
// Runs on Node 24, which strips TypeScript types natively: only erasable syntax and explicit .ts imports.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ssrDir = join(root, 'dist-ssr');
const pages = [
  { lang: 'bg', path: join(root, 'dist', 'index.html') },
  { lang: 'en', path: join(root, 'dist', 'en', 'index.html') },
] as const;
const EMPTY_ROOT = '<div id="root"></div>';

await build({
  root,
  logLevel: 'warn',
  // Bundle every dependency: some (papaparse) are CommonJS and cannot be imported by name from Node.
  ssr: { noExternal: true },
  build: { ssr: 'src/app/prerender.tsx', outDir: ssrDir, emptyOutDir: true, copyPublicDir: false },
});

try {
  const entry = pathToFileURL(join(ssrDir, 'prerender.js')).href;
  const { renderStartPage } = (await import(entry)) as { renderStartPage: (lang: 'bg' | 'en') => string };
  for (const { lang, path } of pages) {
    const html = await readFile(path, 'utf8');
    if (!html.includes(EMPTY_ROOT)) throw new Error(`${path} has no empty ${EMPTY_ROOT} to fill.`);
    await writeFile(path, html.replace(EMPTY_ROOT, `<div id="root">${renderStartPage(lang)}</div>`));
  }
  console.log('Prerendered the start page into dist/index.html and dist/en/index.html');
} finally {
  await rm(ssrDir, { recursive: true, force: true });
}
