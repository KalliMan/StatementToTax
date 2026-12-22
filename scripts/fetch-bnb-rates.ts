// Fetches BNB reference exchange rates into src/rates/data/<CUR>/<year>.json.
// Usage: node scripts/fetch-bnb-rates.ts [--from 2007] [--to 2026] [--currency USD] [--full]
// Only the quarters a file does not yet cover are downloaded; --full downloads every quarter again.
// Runs on Node 24, which strips TypeScript types natively: only erasable syntax and explicit .ts imports.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, sofiaDate, yearOf } from '../src/core/dates.ts';
import type { RateSeries } from '../src/rates/types.ts';
import { getCsv, httpsRequest } from './lib/bnbDownload.ts';
import { parseBnbCsv } from './lib/parseBnbCsv.ts';
import { mergeSeries, type Quarter, quarterStart, quartersToFetch } from './lib/rateRefresh.ts';

const SHIPPED_CURRENCIES = [
  'USD',
  'GBP',
  'CHF',
  'CAD',
  'AUD',
  'JPY',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'TRY',
  'HKD',
];
const DELAY_MS = 2000;
// After this many files in a row fail every retry, BNB is not answering at all, so the run stops.
const MAX_FAILURES_IN_A_ROW = 3;
const BASE_URL =
  'https://www.bnb.bg/Statistics/StExternalSector/StExchangeRates/StERForeignCurrencies/index.htm';

function parseArgs(argv: string[]): { from: number; to: number; currencies: string[]; full: boolean } {
  let from = 2007;
  let to = new Date().getFullYear();
  let currencies = SHIPPED_CURRENCIES;
  const full = argv.includes('--full');
  const pairs = argv.filter((arg) => arg !== '--full');
  for (let i = 0; i < pairs.length; i += 2) {
    const flag = pairs[i];
    const value = pairs[i + 1];
    if (value === undefined) throw new Error(`Missing value for ${flag}`);
    if (flag === '--from') from = Number(value);
    else if (flag === '--to') to = Number(value);
    else if (flag === '--currency') currencies = [value.toUpperCase()];
    else throw new Error(`Unknown argument ${flag}`);
  }
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) throw new Error('Invalid --from/--to');
  return { from, to, currencies, full };
}

function urlFor(currency: string, year: number, quarter: Quarter): string {
  const params = new URLSearchParams({
    downloadOper: 'true',
    group1: 'second',
    periodStartDays: '01',
    periodStartMonths: quarter.startMonth,
    periodStartYear: String(year),
    periodEndDays: quarter.endDay,
    periodEndMonths: quarter.endMonth,
    periodEndYear: String(year),
    valutes: currency,
    search: 'true',
    showChart: 'false',
    showChartButton: 'false',
    type: 'CSV',
  });
  return `${BASE_URL}?${params.toString()}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Downloads the given quarters of one year and joins them into one CSV text (title, headers, data lines). */
async function download(currency: string, year: number, quarters: Quarter[]): Promise<string> {
  let title = '';
  let headers = '';
  const dataLines: string[] = [];
  for (const quarter of quarters) {
    const label = `${currency} ${year} from ${quarterStart(year, quarter)}`;
    const text = await getCsv(urlFor(currency, year, quarter), label, { request: httpsRequest, sleep });
    await sleep(DELAY_MS);
    const lines = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '');
    title = title || (lines[0] ?? '');
    headers = headers || (lines[1] ?? '');
    dataLines.push(...lines.slice(2).filter((line) => /^\d{2}\.\d{2}\.\d{4}\s*,/.test(line)));
  }
  return [title, headers, ...dataLines].join('\n');
}

/** The shipped file for one currency and year, or undefined when there is none yet. */
async function readSeries(path: string): Promise<RateSeries | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as RateSeries;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

/**
 * Last day a fetch made now covers for `year`: the whole of a past year, otherwise yesterday (Sofia), because
 * today's rate may not be published yet (BNB publishes around 17:00); main() moves it to today when it is. The app never fills a later day from an
 * earlier rate, so a stale file stops the calculation instead of using an old rate.
 */
function coveredThrough(year: number): string {
  const today = sofiaDate(new Date().toISOString());
  return year < yearOf(today) ? `${year}-12-31` : addDays(today, -1);
}

/** Brings one file up to date. Returns its last date, or undefined when nothing had to be written. */
async function refresh(
  root: string,
  currency: string,
  year: number,
  today: string,
  full: boolean,
): Promise<string | undefined> {
  const dir = join(root, currency);
  const path = join(dir, `${year}.json`);
  const existing = await readSeries(path);
  const quarters = quartersToFetch(full ? undefined : existing?.through, year, today);
  const first = quarters[0];
  if (!first) return undefined; // Nothing to add, or the year has not started.
  const text = await download(currency, year, quarters);
  let fetched;
  try {
    fetched = parseBnbCsv(text, currency, year);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No data lines') && !existing) {
      console.warn(`Skipped ${currency} ${year}: no data`);
      return undefined;
    }
    throw error;
  }
  const { rates, ...head } = mergeSeries(existing, fetched, quarterStart(year, first));
  // Today's rate, once published, moves the coverage to today.
  const lastDate = Object.keys(rates).sort().at(-1) ?? '';
  const through = [coveredThrough(year), lastDate].sort().at(-1) as string;
  await mkdir(dir, { recursive: true });
  await writeFile(path, JSON.stringify({ ...head, through, rates }, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${currency}/${year}.json (${Object.keys(rates).length} days, through ${through})`);
  return lastDate;
}

async function main(): Promise<void> {
  const { from, to, currencies: currencyList, full } = parseArgs(process.argv.slice(2));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'rates', 'data');
  const today = sofiaDate(new Date().toISOString());
  let written = 0;
  const lastDates: string[] = [];
  const failed: string[] = [];
  let failuresInARow = 0;
  currencies: for (const currency of currencyList) {
    for (let year = from; year <= to; year++) {
      try {
        const lastDate = await refresh(root, currency, year, today, full);
        failuresInARow = 0;
        if (lastDate === undefined) continue;
        written++;
        if (year === to) lastDates.push(`${currency} ${lastDate}`);
      } catch (error) {
        // Keep going: each file stands on its own, and the ones that did download are still worth having.
        const reason = error instanceof Error ? error.message : String(error);
        console.error(reason);
        failed.push(`${currency} ${year}`);
        if (++failuresInARow >= MAX_FAILURES_IN_A_ROW) break currencies;
      }
    }
  }
  console.log(`\nFiles written: ${written}`);
  if (lastDates.length > 0) console.log(`Last date per currency for ${to}: ${lastDates.join(', ')}`);
  if (failed.length > 0) throw new Error(`Failed: ${failed.join(', ')}; run again for the rest`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
