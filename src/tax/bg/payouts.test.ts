import { describe, expect, it } from 'vitest';
import { dec } from '../../core/decimal';
import type { BrokerEvent, PayoutKind, PayoutTool } from '../../core/events';
import { calculate, requiredRates } from './calculate';
import type { CalcResult } from './results';
import { testRateTable } from './testRates';

// Made-up payouts: 500.00 USD on 2026-01-12 (rate 1.1692) and 300.00 USD on 2026-01-09 (1.1642).

let row = 0;

function payout(
  date: string,
  amount: string,
  kind: PayoutKind | undefined,
  tool: PayoutTool = 'content-monetization',
  rest: Partial<BrokerEvent> = {},
): BrokerEvent {
  row += 1;
  return {
    id: `p${row}`,
    source: { broker: 'manual', file: '', row },
    type: 'PAYOUT',
    time: date,
    gross: { amount, currency: 'USD' },
    payout: { payer: 'Meta', tool, ...(kind === undefined ? {} : { kind }) },
    ...rest,
  };
}

const both = (kind: PayoutKind): BrokerEvent[] => [
  payout('2026-01-12', '500.00', kind),
  payout('2026-01-09', '300.00', kind),
];

function run(events: BrokerEvent[]): CalcResult {
  return calculate({ events, taxYear: 2026, rates: testRateTable() });
}

function ok(events: BrokerEvent[]) {
  const result = run(events);
  if (result.status !== 'ok') throw new Error(`Expected ok, got ${JSON.stringify(result.issues)}`);
  return result;
}

const missingFields = (events: BrokerEvent[]): (string | undefined)[] => {
  const result = run(events);
  return result.status === 'blocked' ? result.issues.map((i) => i.params.field) : [];
};

describe('payouts', () => {
  it.each([
    ['freelance', '306', '25', '171.33', '514.00'],
    ['contract', '307', '25', '171.33', '514.00'],
    ['copyright', '304', '40', '274.13', '411.20'],
  ] as const)('%s goes to Appendix 3, code %s', (kind, code, id, expenses, taxable) => {
    const result = ok(both(kind));
    expect(result.appendix3).toHaveLength(1);
    expect(result.appendix3[0]).toMatchObject({ id, gross: '685.33', expenses, taxable });
    const codes = result.appendix3[0]?.codes ?? [];
    expect(codes.map((c) => [c.code, c.gross.value, c.gross.contributors.length])).toEqual([
      [code, '685.33', 2],
    ]);
    // In date order, each with its own day's rate.
    expect(codes[0]?.items.map((i) => [i.date, i.gross.quote?.rate])).toEqual([
      ['2026-01-09', '1.1642'],
      ['2026-01-12', '1.1692'],
    ]);
    expect(result.appendix3Total).toBe(taxable);
    expect(result.appendix6Other.items).toEqual([]);
    expect(result.businessPayouts).toEqual([]);
  });

  it('puts ads into Appendix 6, code 606, with no expenses', () => {
    const result = ok(both('ads'));
    expect(result.appendix6Other).toMatchObject({ code: '606', gross: { value: '685.33' } });
    expect(result.appendix3).toEqual([]);
    expect(result.appendix3Total).toBe('0.00');
    expect(result.appendix6.items).toEqual([]);
  });

  it("only lists a trader's payouts", () => {
    const result = ok(both('business'));
    expect(result.businessPayouts.map((p) => p.gross.original.amount)).toEqual(['300.00', '500.00']);
    expect(result.appendix3).toEqual([]);
    expect(result.appendix6Other.items).toEqual([]);
  });

  it('adds the codes with the same expenses before the expenses, as the form does', () => {
    const result = ok([
      payout('2026-01-12', '500.00', 'freelance', 'stars'),
      payout('2026-01-09', '300.00', 'copyright', 'subscriptions'),
      payout('2026-01-09', '100.00', 'contract', 'other'),
    ]);
    // 427.64 (306), 257.69 (304), 85.90 (307)
    expect(result.appendix3.map((g) => g.codes.map((c) => [c.code, c.gross.value]))).toEqual([
      [['304', '257.69']],
      [
        ['306', '427.64'],
        ['307', '85.90'],
      ],
    ]);
    // 25% of 513.54 is 128.385 → 128.39.
    expect(result.appendix3.map((g) => [g.id, g.gross, g.expenses, g.taxable])).toEqual([
      ['40', '257.69', '103.08', '154.61'],
      ['25', '513.54', '128.39', '385.15'],
    ]);
    expect(result.appendix3Total).toBe('539.76');
  });

  it('adds the euro amounts in full and rounds only the total', () => {
    // 1.00 USD is 0.8553 € each: three of them are 2.5659 €, not 3 × 0.86.
    const result = ok([1, 2, 3].map(() => payout('2026-01-12', '1.00', 'ads')));
    expect(result.appendix6Other.gross.value).toBe('2.57');
  });

  it('shows interest (603) and payouts (606) side by side', () => {
    const interest: BrokerEvent = {
      id: 'i1',
      source: { broker: 'test', file: 't.csv', row: 1 },
      type: 'INTEREST',
      time: '2026-01-13',
      instrument: { symbol: 'BROKERX', kind: 'other' },
      gross: { amount: '10.00', currency: 'EUR' },
      interestKind: 'broker-cash',
    };
    const result = ok([...both('ads'), interest]);
    expect(result.appendix6.gross.value).toBe('10.00');
    expect(result.appendix6Other.gross.value).toBe('685.33');
  });

  it('lists the open questions: the kind for every payout, the amount only for those not in euro', () => {
    const euro = payout('2026-01-12', '10', 'ads', 'stars', { gross: { amount: '10', currency: 'EUR' } });
    const dollars = payout('2026-01-12', '10', 'business');
    const uses = ok([euro, dollars]).openQuestionsUsed;
    expect(uses.map((u) => [u.id, u.option, u.eventIds])).toEqual([
      ['creator-income-kind', 'chosen-by-user', [euro.id, dollars.id]],
      ['payout-amount', 'payer-amount', [dollars.id]],
    ]);
  });

  it('uses the last published rate on a day without one', () => {
    const uses = ok([payout('2026-01-10', '10', 'ads')]).openQuestionsUsed;
    expect(uses.map((u) => u.id)).toContain('no-rate-day');
  });

  it('asks for the rates of the currency the payer used', () => {
    expect(requiredRates(both('ads'), 2026)).toEqual([{ currency: 'USD', year: 2026 }]);
  });

  it('ignores a payout before the tax year and warns about one after it', () => {
    const result = ok([payout('2025-12-31', '10', undefined), payout('2027-01-01', '10', 'ads')]);
    expect(result.appendix6Other.items).toEqual([]);
    expect(result.issues.map((i) => i.code)).toEqual(['event-after-tax-year']);
  });

  it('stops on a payout without a kind, without a positive amount or with tax withheld', () => {
    expect(missingFields([payout('2026-01-12', '10', undefined)])).toEqual(['kind']);
    expect(missingFields([payout('2026-01-12', '0', 'ads')])).toEqual(['gross']);
    expect(missingFields([payout('2026-01-12', '10', 'ads', 'stars', { gross: undefined })])).toEqual([
      'gross',
    ]);
    const taxed = payout('2026-01-12', '10', 'ads', 'stars', {
      taxWithheld: { amount: '1', currency: 'USD' },
    });
    expect(missingFields([taxed])).toEqual(['taxWithheld']);
    const zero = payout('2026-01-12', '10', 'ads', 'stars', {
      taxWithheld: { amount: '0', currency: 'USD' },
    });
    expect(dec(ok([zero]).appendix6Other.gross.value).gt(0)).toBe(true);
  });
});
