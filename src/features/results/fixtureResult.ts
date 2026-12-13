import statementText from '../../brokers/revolut/fixtures/account-statement.csv?raw';
import pnlUsdText from '../../brokers/revolut/fixtures/pnl-usd.csv?raw';
import { compute, prepare } from '../../pipeline';
import type { OkCalcResult } from './resultSections';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The step 3a hand-worked example, calculated with the real shipped rates (for tests). */
export async function fixtureResult(): Promise<OkCalcResult> {
  const prepared = prepare(
    [
      { name: 'account-statement.csv', bytes: encode(statementText) },
      { name: 'pnl-usd.csv', bytes: encode(pnlUsdText) },
    ],
    2026,
  );
  const outcome = await compute(prepared, { countries: {} });
  if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
  return outcome.result;
}
