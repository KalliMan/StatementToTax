// Writes the app's start page as static HTML into dist/index.html, after `vite build`.
// Usage (part of `npm run build`): node scripts/prerender.ts
// Search engines that do not run JavaScript, and link previews, otherwise see only an empty <div id="root">.
// The start page needs no user data, so the prerendered HTML is the same for everyone.
// Runs on Node 24, which strips TypeScript types natively: only erasable syntax and explicit .ts imports.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = join(root, 'dist', 'index.html');
const ssrDir = join(root, 'dist-ssr');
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
  const { renderStartPage } = (await import(entry)) as { renderStartPage: () => string };
  const html = await readFile(indexPath, 'utf8');
  if (!html.includes(EMPTY_ROOT)) throw new Error(`${indexPath} has no empty ${EMPTY_ROOT} to fill.`);
  await writeFile(indexPath, html.replace(EMPTY_ROOT, `<div id="root">${renderStartPage()}</div>`));
  console.log('Prerendered the start page into dist/index.html');
} finally {
  await rm(ssrDir, { recursive: true, force: true });
}
