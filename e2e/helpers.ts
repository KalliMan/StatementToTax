import { expect, test as base } from '@playwright/test';
import type { Download, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { bg } from '../src/i18n/bg';

export { expect, bg };

/**
 * Every test also checks the two promises that only a real browser can check: nothing is sent anywhere (only GET
 * requests, to the site itself and the page-view counter), and the page logs no error (a Content-Security-Policy
 * violation is one).
 */
export const test = base.extend<{ watch: void }>({
  watch: [
    async ({ context, baseURL }, use) => {
      // The tax year is over, so no test depends on the day it runs. Timers keep running.
      await context.clock.setFixedTime(new Date('2027-02-01T12:00:00Z'));
      const bad: string[] = [];
      const errors: string[] = [];
      const own = new URL(baseURL as string).origin;
      await context.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        // The counter is answered here, so the tests never leave the machine.
        if (url.hostname === 'static.cloudflareinsights.com') {
          return route.fulfill({ contentType: 'text/javascript', body: '' });
        }
        if (url.origin !== own || request.method() !== 'GET') {
          bad.push(`${request.method()} ${url.href}`);
          return route.abort();
        }
        return route.continue();
      });
      context.on('page', (page) => {
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
          // Chromium says this for every page: `frame-ancestors` has no effect in a <meta> policy. It blocks nothing.
          const harmless = message.text().includes("'frame-ancestors' is ignored");
          if (message.type() === 'error' && !harmless) errors.push(message.text());
        });
      });
      await use();
      expect(bad, 'requests that send data or leave the site').toEqual([]);
      expect(errors, 'errors in the browser console').toEqual([]);
    },
    { auto: true },
  ],
});

export interface Upload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export const csvFile = (name: string, content: string): Upload => ({
  name,
  mimeType: 'text/csv',
  buffer: Buffer.from(content),
});

/** A file from the repository (made-up data only), by its path from the root. */
export const fixture = (path: string): Upload =>
  csvFile(path.split('/').at(-1) as string, readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

export const nextButton = (page: Page) => page.getByRole('button', { name: bg.nav.next, exact: true });

/** Opens the site and picks the broker cards with these names, ending on the Files step. */
export async function chooseBrokers(page: Page, ...names: RegExp[]) {
  await page.goto('/');
  for (const name of names) await page.getByRole('button', { name }).click();
  await nextButton(page).click();
  await expect(page.getByRole('heading', { level: 2, name: bg.upload.title })).toBeVisible();
}

export async function upload(page: Page, ...files: Upload[]) {
  await page.getByLabel(bg.upload.choose).setInputFiles(files);
}

export async function chooseCountry(page: Page, label: string | RegExp, code: string) {
  const input = page.getByRole('combobox', { name: label });
  await input.click();
  await input.fill(code);
  await input.press('Enter');
}

export async function goToResults(page: Page) {
  await expect(page.getByText(bg.check.allGood)).toBeVisible();
  await nextButton(page).click();
  await expect(page.getByRole('button', { name: bg.declaration.viewForm })).toBeVisible();
}

export async function downloadCsv(page: Page): Promise<{ download: Download; lines: string[][] }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: bg.nav.downloadCsv }).click(),
  ]);
  const text = readFileSync(await download.path(), 'utf8');
  return {
    download,
    lines: text
      .trim()
      .split('\r\n')
      .map((line) => line.split(';')),
  };
}

/**
 * The values of one field in the downloaded CSV, one per row of that section of the form. The decimal separator is
 * always given back as '.', whichever one the file uses.
 */
export function values(
  lines: string[][],
  section: keyof typeof bg.results.sections,
  field: keyof typeof bg.results.fields,
): string[] {
  return lines
    .filter((l) => l[0] === bg.results.sections[section] && l[2] === bg.results.fields[field])
    .map((l) => (l[3] as string).replace(/^(-?\d+),(\d)/, '$1.$2'));
}
