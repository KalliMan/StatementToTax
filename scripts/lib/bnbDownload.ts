// One CSV download from bnb.bg. BNB's firewall rejects some requests at random: it answers HTTP 200 with an
// HTML error page ("This page can't be displayed") where the CSV should be, and the same URL works a little
// later. So anything that is not a CSV is retried, with growing pauses.
// The request is made with node:https, sending only a user agent. Node's fetch adds browser-like headers
// (sec-fetch-mode, accept-language) and was rejected about half of the time, node:https far less often
// (measured 22 December 2026).
import { get } from 'node:https';

// bnb.bg's firewall also rejects user agents containing the word "script", so the agent is called "fetcher".
const USER_AGENT = 'StatementToTax rates fetcher';

/**
 * Pauses before the 2nd, 3rd, ... attempt, in milliseconds. The rejections come in bursts (seen: 7 in a row in
 * 2.5 minutes), so the last pauses are long.
 */
export const RETRY_DELAYS_MS = [3000, 10000, 30000, 60000, 120000, 180000, 300000];

export interface Reply {
  status: number;
  contentType: string;
  text: string;
}

/** One GET over a new connection. */
export function httpsRequest(url: string): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const options = {
      agent: false,
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(60_000),
    };
    get(url, options, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () =>
        resolve({
          status: response.statusCode ?? 0,
          contentType: response.headers['content-type'] ?? '',
          text: Buffer.concat(chunks).toString('utf8'),
        }),
      );
    }).on('error', reject);
  });
}

export interface DownloadDeps {
  request: (url: string) => Promise<Reply>;
  sleep: (ms: number) => Promise<void>;
}

/** The CSV text at `url`; throws after the last retry, naming `label` and what BNB sent instead. */
export async function getCsv(url: string, label: string, deps: DownloadDeps): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { status, contentType, text } = await deps.request(url);
      if (status !== 200) throw new Error(`HTTP ${status}`);
      if (!contentType.includes('csv')) {
        const plain = text
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        throw new Error(`not a CSV (${contentType}): ${plain.slice(0, 200)}`);
      }
      return text;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined) {
        throw new Error(`BNB download failed for ${label} after ${attempt + 1} attempts: ${reason}`, {
          cause: error,
        });
      }
      console.warn(`Retrying ${label} in ${delay / 1000} s (attempt ${attempt + 1} failed: ${reason})`);
      await deps.sleep(delay);
    }
  }
}
