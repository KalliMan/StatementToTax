// Fetches BNB reference exchange rates into src/rates/data/<CUR>/<year>.json.
// Usage: node scripts/fetch-bnb-rates.ts [--from 2007] [--to 2026] [--currency USD]
// Runs on Node 24, which strips TypeScript types natively: only erasable syntax and explicit .ts imports.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, sofiaDate, yearOf } from '../src/core/dates.ts';
import { parseBnbCsv } from './lib/parseBnbCsv.ts';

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
const DELAY_MS = 300;
const BASE_URL =
  'https://www.bnb.bg/Statistics/StExternalSector/StExchangeRates/StERForeignCurrencies/index.htm';

function parseArgs(argv: string[]): { from: number; to: number; currencies: string[] } {
  let from = 2007;
  let to = new Date().getFullYear();
  let currencies = SHIPPED_CURRENCIES;
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`Missing value for ${flag}`);
    if (flag === '--from') from = Number(value);
    else if (flag === '--to') to = Number(value);
    else if (flag === '--currency') currencies = [value.toUpperCase()];
    else throw new Error(`Unknown argument ${flag}`);
  }
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) throw new Error('Invalid --from/--to');
  return { from, to, currencies };
}

// BNB rejects periods longer than 3 months ("Избран е твърде голям период"), so a year is fetched as 4 quarters.
const QUARTERS = [
  { startMonth: '01', endMonth: '03', endDay: '31' },
  { startMonth: '04', endMonth: '06', endDay: '30' },
  { startMonth: '07', endMonth: '09', endDay: '30' },
  { startMonth: '10', endMonth: '12', endDay: '31' },
];

function urlFor(currency: string, year: number, quarter: (typeof QUARTERS)[number]): string {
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

// bnb.bg's firewall rejects user agents containing the word "script", so the agent is called "fetcher".
const USER_AGENT = 'StatementToTax rates fetcher';

/** One GET, sequential; transient network errors and HTTP 5xx are retried up to 3 times. */
async function get(url: string, label: string): Promise<{ contentType: string; text: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (response.status >= 500 && attempt < 4) throw new Error(`HTTP ${response.status}`);
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${label}`);
      return { contentType: response.headers.get('content-type') ?? '', text: await response.text() };
    } catch (error) {
      if (attempt >= 4) throw error;
      console.warn(
        `Retrying ${label} (attempt ${attempt} failed: ${error instanceof Error ? error.message : error})`,
      );
      await sleep(2000 * attempt);
    }
  }
}

/** Downloads the four quarters of one year and joins them into one CSV text (title, headers, all data lines). */
async function download(currency: string, year: number): Promise<string> {
  let title = '';
  let headers = '';
  const dataLines: string[] = [];
  for (const quarter of QUARTERS) {
    const { contentType, text } = await get(urlFor(currency, year, quarter), `${currency} ${year}`);
    await sleep(DELAY_MS);
    if (!contentType.includes('csv')) {
      throw new Error(
        `BNB did not return a CSV for ${currency} ${year} (${contentType}): ${text.slice(0, 200)}`,
      );
    }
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

/**
 * Last day a fetch made now covers for `year`: the whole of a past year, otherwise yesterday (Sofia), because
 * today's rate may not be published yet (BNB publishes around 17:00); main() moves it to today when it is. The app never fills a later day from an
 * earlier rate, so a stale file stops the calculation instead of using an old rate.
 */
function coveredThrough(year: number): string {
  const today = sofiaDate(new Date().toISOString());
  return year < yearOf(today) ? `${year}-12-31` : addDays(today, -1);
}

async function main(): Promise<void> {
  const { from, to, currencies } = parseArgs(process.argv.slice(2));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'rates', 'data');
  let written = 0;
  const lastDates: string[] = [];
  for (const currency of currencies) {
    for (let year = from; year <= to; year++) {
      const text = await download(currency, year);
      let series;
      try {
        series = parseBnbCsv(text, currency, year);
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('No data lines')) {
          console.warn(`Skipped ${currency} ${year}: no data`);
          continue;
        }
        throw error;
      }
      const { rates, ...head } = series;
      // Today's rate, once published, moves the coverage to today.
      const lastDate = Object.keys(rates).sort().at(-1) ?? '';
      const through = [coveredThrough(year), lastDate].sort().at(-1) as string;
      const withCoverage = { ...head, through, rates };
      const dir = join(root, currency);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${year}.json`), JSON.stringify(withCoverage, null, 2) + '\n', 'utf8');
      written++;
      console.log(`Wrote ${currency}/${year}.json (${Object.keys(series.rates).length} days)`);
      if (year === to) {
        const dates = Object.keys(series.rates);
        lastDates.push(`${currency} ${dates[dates.length - 1]}`);
      }
    }
  }
  console.log(`\nFiles written: ${written}`);
  console.log(`Last date per currency for ${to}: ${lastDates.join(', ')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
