// Builds src/reference/issuerCountries.json: ticker -> ISO country of incorporation, from public SEC EDGAR data.
// Usage: SEC_USER_AGENT="Name contact@example.com" node scripts/fetch-issuer-countries.ts
// The SEC requires every automated client to send a User-Agent with a name and a contact email. It is read from
// the environment only: it is never written to the repo, to the output file or to the logs.
// Runs on Node 24, which strips TypeScript types natively: only erasable syntax and explicit .ts imports.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIssuerTable, cikKey, type TickerCik } from './lib/buildIssuerTable.ts';

const TICKERS_URL = 'https://www.sec.gov/files/company_tickers_exchange.json';
const SUBMISSIONS_URL = (cik: string) => `https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`;
// The SEC allows at most 10 requests a second; this stays at 5 or fewer.
const DELAY_MS = 200;
const RETRIES = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function userAgent(): string {
  const value = process.env['SEC_USER_AGENT']?.trim();
  if (!value) {
    throw new Error(
      'SEC_USER_AGENT is not set. The SEC requires a User-Agent with a name and a contact email, ' +
        'for example SEC_USER_AGENT="Your Name you@example.com". It is used for the requests only and never stored.',
    );
  }
  return value;
}

/** One GET of a JSON document; the User-Agent is never part of an error message. */
async function getJson(url: string, agent: string): Promise<unknown> {
  const response = await fetch(url, { headers: { 'User-Agent': agent, Accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

/** A request paced by DELAY_MS, retried up to RETRIES more times. Returns undefined when every attempt failed. */
async function getJsonWithRetry(url: string, agent: string): Promise<unknown> {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    await sleep(DELAY_MS * (attempt + 1));
    try {
      return await getJson(url, agent);
    } catch {
      // try again; the caller counts a CIK that never answered
    }
  }
  return undefined;
}

function parseTickers(json: unknown): TickerCik[] {
  const doc = json as { fields?: unknown; data?: unknown };
  if (!Array.isArray(doc.fields) || !Array.isArray(doc.data)) {
    throw new Error('Unexpected shape of company_tickers_exchange.json');
  }
  const cikIndex = doc.fields.indexOf('cik');
  const tickerIndex = doc.fields.indexOf('ticker');
  if (cikIndex < 0 || tickerIndex < 0)
    throw new Error('company_tickers_exchange.json has no cik/ticker columns');
  const result: TickerCik[] = [];
  for (const row of doc.data as unknown[]) {
    if (!Array.isArray(row)) continue;
    const cik = row[cikIndex];
    const ticker = row[tickerIndex];
    if ((typeof cik === 'number' || typeof cik === 'string') && typeof ticker === 'string') {
      result.push({ ticker, cik });
    }
  }
  return result;
}

async function main(): Promise<void> {
  const agent = userAgent();
  const tickers = parseTickers(await getJson(TICKERS_URL, agent));
  const ciks = [...new Set(tickers.map((entry) => cikKey(entry.cik)))];
  console.log(`${tickers.length} tickers, ${ciks.length} companies`);

  const incorporation = new Map<string, string>();
  let failed = 0;
  for (const [index, cik] of ciks.entries()) {
    const json = await getJsonWithRetry(SUBMISSIONS_URL(cik), agent);
    if (json === undefined) {
      failed++;
    } else {
      const code = (json as { stateOfIncorporation?: unknown }).stateOfIncorporation;
      if (typeof code === 'string') incorporation.set(cik, code);
    }
    if ((index + 1) % 500 === 0) console.log(`  ${index + 1} / ${ciks.length}`);
  }

  const countries = buildIssuerTable(tickers, incorporation);
  const written = Object.keys(countries).length;
  const file = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    'src',
    'reference',
    'issuerCountries.json',
  );
  await mkdir(dirname(file), { recursive: true });
  const output = { source: 'SEC EDGAR', fetched: new Date().toISOString().slice(0, 10), countries };
  await writeFile(file, JSON.stringify(output, null, 2) + '\n', 'utf8');

  console.log(`\nTickers written: ${written}`);
  console.log(`Tickers left out (no country known): ${tickers.length - written}`);
  console.log(`Companies that could not be fetched: ${failed}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
