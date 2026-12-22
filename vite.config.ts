import { defineConfig, type Plugin } from 'vite';
import { configDefaults } from 'vitest/config';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { CLOUDFLARE_SCRIPT, csp } from './scripts/lib/csp.ts';

// Cloudflare Web Analytics site token (public: it is visible in the page anyway). Empty = no analytics: no script
// is added and the CSP allows no host but the site itself. When set, the build adds Cloudflare's beacon, which
// counts page views without cookies, and the CSP allows exactly the two Cloudflare hosts the beacon needs.
// The policy of each page is in scripts/lib/csp.ts.
// The beacon never sees file contents as data: files are read in memory and never put in a request.
const CLOUDFLARE_ANALYTICS_TOKEN: string = 'fa62175da0da4d83b3dd399cadba40e9';

function contentSecurityPolicy(): Plugin {
  const analytics = CLOUDFLARE_ANALYTICS_TOKEN !== '';
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: (_html, context) => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: csp(context.path, analytics),
        },
        injectTo: 'head-prepend',
      },
      ...(analytics
        ? [
            {
              tag: 'script',
              attrs: {
                defer: true,
                src: `${CLOUDFLARE_SCRIPT}/beacon.min.js`,
                'data-cf-beacon': JSON.stringify({ token: CLOUDFLARE_ANALYTICS_TOKEN }),
              },
              injectTo: 'body' as const,
            },
          ]
        : []),
    ],
  };
}

// Static Bulgarian guide pages (plain HTML, no React), one folder each under nasoki/. Built as extra pages so they
// get the same CSP and analytics as the app. See docs/plans/step-9b-guide-pages.md.
const GUIDE_DIR = resolve(import.meta.dirname, 'nasoki');
const guidePages = Object.fromEntries(
  readdirSync(GUIDE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => [`nasoki/${entry.name}`, resolve(GUIDE_DIR, entry.name, 'index.html')]),
);

export default defineConfig({
  base: '/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        en: resolve(import.meta.dirname, 'en/index.html'),
        nasoki: resolve(GUIDE_DIR, 'index.html'),
        contact: resolve(import.meta.dirname, 'contact/index.html'),
        ...guidePages,
      },
    },
  },
  plugins: [react(), contentSecurityPolicy()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // The browser tests in e2e/ are run by Playwright (`npm run e2e`).
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});
