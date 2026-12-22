import statementText from '../../brokers/revolut/fixtures/account-statement.csv?raw';
import pnlUsdText from '../../brokers/revolut/fixtures/pnl-usd.csv?raw';
import type { BrokerEvent } from '../../core/events';
import { compute, prepare } from '../../pipeline';
import { calculate } from '../../tax/bg/calculate';
import { testRateTable } from '../../tax/bg/testRates';
import type { OkCalcResult } from '../../lib/resultSections';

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

/** Made-up broker interest events: one with 20% tax withheld (USD), one in euro, one from lending shares. */
const interestEvents: BrokerEvent[] = [
  {
    id: 'trading212:interest.csv:3',
    source: { broker: 'trading212', file: 'interest.csv', row: 3 },
    type: 'INTEREST',
    time: '2026-01-12',
    instrument: { symbol: 'BROKERX', name: 'Broker X', kind: 'other', country: 'IE' },
    gross: { amount: '10.00', currency: 'USD' },
    taxWithheld: { amount: '2.00', currency: 'USD' },
    interestKind: 'broker-cash',
  },
  {
    id: 'trading212:interest.csv:4',
    source: { broker: 'trading212', file: 'interest.csv', row: 4 },
    type: 'INTEREST',
    time: '2026-01-13',
    instrument: { symbol: 'BROKERX', name: 'Broker X', kind: 'other', country: 'IE' },
    gross: { amount: '0.12', currency: 'EUR' },
    interestKind: 'broker-cash',
  },
  {
    id: 'trading212:interest.csv:5',
    source: { broker: 'trading212', file: 'interest.csv', row: 5 },
    type: 'INTEREST',
    time: '2026-01-14',
    instrument: { symbol: 'BROKERX', name: 'Broker X', kind: 'other', country: 'IE' },
    gross: { amount: '0.30', currency: 'EUR' },
    interestKind: 'securities-lending',
  },
];

/** The fixture result plus Appendix 6 and Appendix 9 Part II from the made-up interest above (for tests). */
export async function fixtureResultWithInterest(): Promise<OkCalcResult> {
  const base = await fixtureResult();
  const interest = calculate({ events: interestEvents, taxYear: 2026, rates: testRateTable() });
  if (interest.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(interest.issues)}`);
  return {
    ...base,
    appendix6: interest.appendix6,
    appendix9Part2: interest.appendix9Part2,
    openQuestionsUsed: [...base.openQuestionsUsed, ...interest.openQuestionsUsed],
  };
}
