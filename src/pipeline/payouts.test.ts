import { describe, expect, it } from 'vitest';
import type { ManualEntry } from '../brokers/manual';
import { compute, prepare } from './index';

const payout = (id: string, date: string, amount: string, tool = 'content-monetization'): ManualEntry =>
  ({ id, kind: 'payout', tool, date, currency: 'USD', amount, taxWithheld: '0' }) as ManualEntry;

const entries = [payout('a', '2026-01-12', '500.00'), payout('b', '2026-01-09', '300.00')];

async function okOf(manual: ManualEntry[], payoutKinds: Record<string, 'freelance' | 'ads' | 'business'>) {
  const outcome = await compute(prepare([], 2026, manual), { countries: {}, payoutKinds });
  if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
  return outcome;
}

describe('payouts through the pipeline', () => {
  it('asks the kind of income once per tool and waits for every answer', async () => {
    const two = [...entries, payout('c', '2026-01-09', '10', 'stars')];
    const prepared = prepare([], 2026, two);
    const questions = [
      { tool: 'content-monetization', count: 2 },
      { tool: 'stars', count: 1 },
    ];

    const none = await compute(prepared, { countries: {} });
    expect(none).toMatchObject({
      status: 'needs-input',
      payoutQuestions: questions,
      countryQuestions: [],
    });
    const one = await compute(prepared, { countries: {}, payoutKinds: { stars: 'ads' } });
    expect(one.status).toBe('needs-input');

    // The questions stay, to be changed.
    const done = await okOf(two, { 'content-monetization': 'freelance', stars: 'ads' });
    expect(done.payoutQuestions).toEqual(questions);
    expect(done.result.appendix3[0]).toMatchObject({ id: '25', expenses: '171.33', taxable: '514.00' });
    expect(done.result.appendix6Other.gross.value).toBe('8.59');
  });

  it('calculates with the shipped BNB rates', async () => {
    const { result } = await okOf(entries, { 'content-monetization': 'ads' });
    expect(result.appendix6Other.gross.value).toBe('685.33');
  });

  it('does not mix payouts from Meta with shares of META', async () => {
    const lot: ManualEntry = {
      id: 'l',
      kind: 'lot',
      label: 'META',
      name: 'Meta Platforms',
      country: 'US',
      instrumentKind: 'share',
      date: '2026-01-05',
      currency: 'USD',
      quantity: '3',
      totalCost: '300',
    };
    const alone = await okOf([lot], {});
    const together = await okOf([lot, ...entries], { 'content-monetization': 'ads' });
    expect(together.result.appendix8Part1).toEqual(alone.result.appendix8Part1);
    expect(together.result.sales).toEqual([]);
    expect(together).not.toHaveProperty('securityQuestions');
  });
});
