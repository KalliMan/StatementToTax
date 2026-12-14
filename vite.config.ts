/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Cloudflare Web Analytics site token (public: it is visible in the page anyway). Empty = no analytics: no script
// is added and the CSP allows no host but the site itself. When set, the build adds Cloudflare's beacon, which
// counts page views without cookies, and the CSP allows exactly the two Cloudflare hosts the beacon needs.
// The beacon never sees file contents as data: files are read in memory and never put in a request.
const CLOUDFLARE_ANALYTICS_TOKEN: string = 'fa62175da0da4d83b3dd399cadba40e9';
const CLOUDFLARE_SCRIPT = 'https://static.cloudflareinsights.com';
const CLOUDFLARE_REPORT = 'https://cloudflareinsights.com';

function csp(analytics: boolean): string {
  const scripts = analytics ? `'self' ${CLOUDFLARE_SCRIPT}` : "'self'";
  const connect = analytics ? `'self' ${CLOUDFLARE_REPORT}` : "'self'";
  return `default-src 'self'; script-src ${scripts}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src ${connect}; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`;
}

function contentSecurityPolicy(): Plugin {
  const analytics = CLOUDFLARE_ANALYTICS_TOKEN !== '';
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: csp(analytics) },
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

export default defineConfig({
  base: '/',
  plugins: [react(), contentSecurityPolicy()],
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
});
