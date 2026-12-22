import { describe, expect, it } from 'vitest';
import { Dec } from '../../core/decimal';
import type { BrokerEvent, EventType, Instrument, Money } from '../../core/events';
import { calculate, requiredRates } from './calculate';
import type { CalcResult } from './results';
import { RateTable } from '../../rates/RateTable';
import { testRateTable, usd2025, usd2026 } from './testRates';

const X: Instrument = { symbol: 'XXX', isin: 'US0000000001', country: 'US', name: 'X Corp' };
const Y: Instrument = { symbol: 'YYY', isin: 'US0000000002', country: 'US', kind: 'etf' };
const Z: Instrument = { symbol: 'ZZZ', isin: 'US0000000003', country: 'US' };
const S: Instrument = { symbol: 'SSS', isin: 'US0000000004', country: 'US', name: 'S Inc' };

const usd = (amount: string) => ({ amount, currency: 'USD' });
let row = 0;

function ev(id: string, type: EventType, time: string, rest: Partial<BrokerEvent> = {}): BrokerEvent {
  row += 1;
  return { id, source: { broker: 'test', file: 'test.csv', row }, type, time, ...rest };
}

function scenario(): BrokerEvent[] {
  return [
    ev('A1', 'BUY', '2026-01-05', {
      instrument: X,
      quantity: '10',
      price: usd('100'),
      gross: usd('1000'),
      fees: usd('1'),
    }),
    ev('A2', 'BUY', '2026-01-06', { instrument: X, quantity: '5', price: usd('120'), gross: usd('600') }),
    ev('A3', 'SELL', '2026-01-12', { instrument: X, quantity: '6', price: usd('130'), gross: usd('780') }),
    ev('A4', 'DIVIDEND', '2026-01-15', { instrument: X, gross: usd('10'), taxWithheld: usd('1') }),
    ev('B1', 'BUY', '2025-12-01', {
      instrument: Y,
      quantity: '3',
      price: usd('111.11'),
      gross: usd('333.33'),
    }),
    ev('B2', 'BUY', '2025-12-02', {
      instrument: Y,
      quantity: '1',
      price: usd('127.77'),
      gross: usd('127.77'),
    }),
    ev('B3', 'BUY', '2025-12-03', {
      instrument: Y,
      quantity: '3',
      price: usd('83.35'),
      gross: usd('250.05'),
    }),
    ev('B4', 'SELL', '2026-01-07', { instrument: Y, quantity: '7', price: usd('100'), gross: usd('700') }),
    ev('C1', 'BUY', '2026-01-08', { instrument: Z, quantity: '4', price: usd('25'), gross: usd('100') }),
    ev('C2', 'SELL', '2026-01-13', {
      instrument: Z,
      quantity: '4',
      price: usd('20'),
      gross: usd('80'),
      fees: usd('1'),
    }),
    ev('D1', 'BUY', '2026-01-05', { instrument: S, quantity: '2', price: usd('300'), gross: usd('600') }),
    ev('D2', 'SPLIT', '2026-01-06', { instrument: S, quantityBefore: '2', quantityAfter: '6' }),
    ev('D3', 'SELL', '2026-01-08', { instrument: S, quantity: '3', price: usd('110'), gross: usd('330') }),
    ev('D4', 'DIVIDEND', '2026-01-15', { instrument: S, gross: usd('20'), taxWithheld: usd('0') }),
  ];
}

function run(
  events: BrokerEvent[],
  options?: Parameters<typeof calculate>[0]['options'],
  taxYear = 2026,
): CalcResult {
  return calculate({ events, taxYear, rates: testRateTable(), options });
}

function ok(result: CalcResult) {
  if (result.status !== 'ok') throw new Error(`Expected ok, got ${JSON.stringify(result.issues)}`);
  return result;
}

describe('calculate: hand-worked scenario', () => {
  const result = ok(run(scenario()));

  it('computes every sale', () => {
    const byId = Object.fromEntries(result.sales.map((s) => [s.eventId, s]));
    expect(byId['A3']?.salePrice.eur).toBe('667.12');
    expect(byId['A3']?.cost.eur).toBe('548.28');
    expect(byId['A3']?.gain).toBe('118.84');
    expect(byId['B4']?.salePrice.eur).toBe('599.11');
    expect(byId['B4']?.cost.eur).toBe('610.53');
    expect(byId['B4']?.gain).toBe('-11.42');
    expect(byId['C2']?.salePrice.eur).toBe('67.79');
    expect(byId['C2']?.cost.eur).toBe('85.65');
    expect(byId['C2']?.gain).toBe('-17.86');
    expect(byId['D3']?.salePrice.eur).toBe('282.66');
    expect(byId['D3']?.cost.eur).toBe('257.20');
    expect(byId['D3']?.gain).toBe('25.46');
  });

  it('uses the per-lot leva amounts', () => {
    // The leva amounts live on the lots; they are visible in a run that keeps Y held.
    const held = ok(run(scenario().filter((e) => e.id !== 'B4')));
    const y = held.appendix8Part1.find((r) => r.instrument.symbol === 'YYY');
    expect(y?.lots.map((l) => l.conversions[0]?.bgn)).toEqual(['559.79', '215.17', '419.14']);
  });

  it('computes Appendix 5 Table 2', () => {
    expect(result.appendix5.code).toBe('508');
    expect(result.appendix5.salePrice.value).toBe('1616.68');
    expect(result.appendix5.acquisitionCost.value).toBe('1501.66');
    expect(result.appendix5.profit.value).toBe('144.30');
    expect(result.appendix5.loss.value).toBe('29.28');
    expect(result.appendix5.loss.contributors).toEqual(['B4', 'C2']);
  });

  it('computes Appendix 8 Part I', () => {
    expect(result.appendix8Part1.map((r) => r.instrument.symbol)).toEqual(['SSS', 'XXX']);
    const x = result.appendix8Part1.find((r) => r.instrument.symbol === 'XXX');
    expect(x?.quantity).toBe('9');
    expect(x?.acquisitionDate).toBe('2026-01-05');
    expect(x?.costOriginal).toEqual({ amount: '960.60', currency: 'USD' });
    expect(x?.costEur).toBe('822.43');
    expect(x?.lots).toHaveLength(2);
    expect(x?.country).toBe('US');
    const s = result.appendix8Part1.find((r) => r.instrument.symbol === 'SSS');
    expect(s?.quantity).toBe('3');
    expect(s?.acquisitionDate).toBe('2026-01-05');
    expect(s?.costOriginal).toEqual({ amount: '300.00', currency: 'USD' });
    expect(s?.costEur).toBe('257.20');
  });

  it('computes Appendix 8 Part III', () => {
    const [s, x] = result.appendix8Part3;
    expect(x?.instrument.symbol).toBe('XXX');
    expect(x).toMatchObject({
      gross: '8.60',
      foreignTax: '0.86',
      bgTax: '0.43',
      allowedCredit: '0.43',
      taxDue: '0.00',
      incomeCode: '8141',
      methodCode: '1',
      country: 'US',
    });
    expect(s?.instrument.symbol).toBe('SSS');
    expect(s).toMatchObject({
      gross: '17.21',
      foreignTax: '0.00',
      bgTax: '0.86',
      allowedCredit: '0.00',
      taxDue: '0.86',
    });
  });

  it('reports the open questions that affected the numbers', () => {
    const byId = Object.fromEntries(result.openQuestionsUsed.map((q) => [q.id, q]));
    expect(byId['leva-cost-rounding']?.eventIds).toEqual(expect.arrayContaining(['B1', 'B2', 'B3']));
    expect(byId['leva-cost-rounding']?.option).toBe('bgn-per-lot');
    expect(byId['app8-part1-grouping']?.eventIds).toEqual(expect.arrayContaining(['A1', 'A2']));
    expect(byId['sale-fees']?.eventIds).toEqual(['C2']);
    expect(byId['no-rate-day']).toBeUndefined();
    expect(byId['etf-in-appendix8']).toBeUndefined();
    expect(byId['employee-share-cost']).toBeUndefined();
  });

  it('reports the effect of the other leva rounding policies', () => {
    expect(result.levaRoundingImpact).toEqual([
      { policy: 'eur-per-lot', salePrice: '0.00', acquisitionCost: '0.00', profit: '0.00', loss: '0.00' },
      { policy: 'none', salePrice: '0.00', acquisitionCost: '0.01', profit: '0.00', loss: '0.01' },
    ]);
  });

  it('keeps salePrice - acquisitionCost = profit - loss exactly', () => {
    const a = result.appendix5;
    expect(
      new Dec(a.salePrice.value)
        .minus(a.acquisitionCost.value)
        .equals(new Dec(a.profit.value).minus(a.loss.value)),
    ).toBe(true);
  });
});

describe('calculate: options', () => {
  it('without intermediate rounding the cost is 1501.67 and the loss 29.29', () => {
    const r = ok(run(scenario(), { levaCostRounding: 'none' }));
    expect(r.appendix5.acquisitionCost.value).toBe('1501.67');
    expect(r.appendix5.loss.value).toBe('29.29');
    expect(r.sales.find((s) => s.eventId === 'B4')?.cost.eur).toBe('610.54');
  });
});

describe('calculate: dates and rates', () => {
  it('uses the Sofia date and the previous rate on a Saturday', () => {
    const r = ok(
      run([
        ev('E1', 'BUY', '2026-01-09T23:30:00Z', {
          instrument: X,
          quantity: '1',
          price: usd('100'),
          gross: usd('100'),
        }),
      ]),
    );
    const lot = r.appendix8Part1[0]?.lots[0];
    expect(lot?.date).toBe('2026-01-10');
    expect(lot?.conversions[0]?.quote?.rateDate).toBe('2026-01-09');
    expect(lot?.conversions[0]?.quote?.rate).toBe('1.1642');
    expect(lot?.conversions[0]?.quote?.noRateDay).toBe(true);
    expect(r.openQuestionsUsed.map((q) => q.id)).toContain('no-rate-day');
  });

  it('blocks with missing-rate when no rate is within 10 days', () => {
    const r = run([
      ev('E2', 'BUY', '2026-02-02', { instrument: X, quantity: '1', price: usd('100'), gross: usd('100') }),
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues).toContainEqual(
      expect.objectContaining({
        severity: 'blocking',
        code: 'missing-rate',
        params: { currency: 'USD', date: '2026-02-02' },
      }),
    );
  });

  it('blocks with rates-not-yet-loaded for a day after the shipped data, instead of reusing an older rate', () => {
    const rates = new RateTable([usd2025, { ...usd2026, through: '2026-01-15' }]);
    const buy = ev('E3', 'BUY', '2026-01-16', {
      instrument: X,
      quantity: '1',
      price: usd('100'),
      gross: usd('100'),
    });
    const r = calculate({ events: [buy], taxYear: 2026, rates });
    expect(r.status).toBe('blocked');
    expect(r.issues).toContainEqual(
      expect.objectContaining({
        severity: 'blocking',
        code: 'rates-not-yet-loaded',
        params: { currency: 'USD', date: '2026-01-16', through: '2026-01-15' },
      }),
    );
  });
});

describe('calculate: blocking issues', () => {
  it('blocks a sale without purchases (holding-negative)', () => {
    const sell = ev('F1', 'SELL', '2026-01-12', {
      instrument: X,
      quantity: '1',
      price: usd('100'),
      gross: usd('100'),
    });
    const r = run([sell]);
    expect(r.status).toBe('blocked');
    expect(r.issues).toEqual([
      {
        severity: 'blocking',
        code: 'holding-negative',
        source: sell.source,
        params: { instrument: 'XXX (US0000000001)', date: '2026-01-12', quantity: '0' },
      },
    ]);
  });

  it('blocks a corporate action and reports every issue', () => {
    const r = run([
      ev('G1', 'CORPORATE_ACTION', '2026-01-06', { instrument: X }),
      ev('G2', 'BUY', '2026-01-05', { instrument: X, quantity: '1', price: usd('100'), gross: usd('100') }),
      ev('G3', 'TRANSFER_IN', '2026-01-07', { instrument: X }),
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues.filter((i) => i.code === 'unsupported-event-type').map((i) => i.params)).toEqual([
      { type: 'CORPORATE_ACTION' },
      { type: 'TRANSFER_IN' },
    ]);
  });

  it('blocks a held instrument without a country', () => {
    const noCountry: Instrument = { symbol: 'NNN', isin: 'US0000000009' };
    const r = run([
      ev('H1', 'BUY', '2026-01-05', {
        instrument: noCountry,
        quantity: '1',
        price: usd('100'),
        gross: usd('100'),
      }),
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues.map((i) => i.code)).toEqual(['missing-country']);
    expect(r.issues[0]?.params).toEqual({ instrument: 'NNN (US0000000009)' });
  });

  it('blocks any event that needs review', () => {
    const r = run([
      ev('I1', 'BUY', '2026-01-05', {
        instrument: X,
        quantity: '1',
        price: usd('100'),
        gross: usd('100'),
        needsReview: 'split-same-day',
      }),
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues).toContainEqual(
      expect.objectContaining({ code: 'event-needs-review', params: { reason: 'split-same-day' } }),
    );
  });

  it('ignores CASH and FEE', () => {
    const ignored = ok(
      run([
        ev('J2', 'CASH', '2026-02-01', { gross: usd('1') }),
        ev('J3', 'FEE', '2026-02-01', { gross: usd('1') }),
      ]),
    );
    expect(ignored.issues).toEqual([]);
    expect(ignored.appendix5.salePrice.value).toBe('0.00');
    expect(ignored.appendix6.gross.value).toBe('0.00');
  });

  it('blocks an unsupported tax year', () => {
    const r = run(scenario(), undefined, 2025);
    expect(r.status).toBe('blocked');
    expect(r.issues).toEqual([
      { severity: 'blocking', code: 'unsupported-tax-year', params: { year: '2025' } },
    ]);
  });

  it('blocks a split that does not match the holding', () => {
    const r = run([
      ev('K1', 'BUY', '2026-01-05', { instrument: S, quantity: '2', price: usd('300'), gross: usd('600') }),
      ev('K2', 'SPLIT', '2026-01-06', { instrument: S, quantityBefore: '3', quantityAfter: '9' }),
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues.map((i) => i.code)).toEqual(['split-mismatch']);
    expect(r.issues[0]?.params).toEqual({ instrument: 'SSS (US0000000004)', expected: '3', actual: '2' });
  });

  it('blocks missing fields', () => {
    const r = run([
      ev('L1', 'BUY', '2026-01-05', { instrument: X, price: usd('100') }),
      ev('L2', 'DIVIDEND', '2026-01-05', { instrument: X, gross: usd('1') }),
    ]);
    expect(r.issues.map((i) => i.params['field'])).toEqual(['quantity', 'taxWithheld']);
  });
});

describe('calculate: warnings and holdings', () => {
  it('warns about an event after the tax year and still succeeds', () => {
    const late = ev('M1', 'BUY', '2027-01-02', {
      instrument: X,
      quantity: '1',
      price: usd('100'),
      gross: usd('100'),
    });
    const r = ok(run([...scenario(), late]));
    expect(r.issues).toEqual([
      {
        severity: 'warning',
        code: 'event-after-tax-year',
        source: late.source,
        params: { date: '2027-01-02' },
      },
    ]);
    expect(r.appendix5.salePrice.value).toBe('1616.68');
  });

  it('starts a new holding (and acquisition date) after a holding reaches zero', () => {
    const r = ok(
      run([
        ev('N1', 'BUY', '2026-01-05', { instrument: X, quantity: '1', price: usd('100'), gross: usd('100') }),
        ev('N2', 'SELL', '2026-01-06', {
          instrument: X,
          quantity: '1',
          price: usd('100'),
          gross: usd('100'),
        }),
        ev('N3', 'BUY', '2026-01-07', { instrument: X, quantity: '2', price: usd('100'), gross: usd('200') }),
      ]),
    );
    expect(r.appendix8Part1).toHaveLength(1);
    expect(r.appendix8Part1[0]?.acquisitionDate).toBe('2026-01-07');
    expect(r.appendix8Part1[0]?.lots).toHaveLength(1);
    expect(r.appendix8Part1[0]?.quantity).toBe('2');
  });

  it('excludes funds from Appendix 8 Part I and lists ETFs with their open question', () => {
    const fund: Instrument = { symbol: 'FND', isin: 'US0000000007', kind: 'fund' };
    const r = ok(
      run([
        ev('O1', 'BUY', '2026-01-05', {
          instrument: fund,
          quantity: '1',
          price: usd('100'),
          gross: usd('100'),
        }),
        ev('O2', 'BUY', '2026-01-05', { instrument: Y, quantity: '1', price: usd('100'), gross: usd('100') }),
      ]),
    );
    expect(r.appendix8Part1.map((h) => h.instrument.symbol)).toEqual(['YYY']);
    expect(r.openQuestionsUsed.map((q) => q.id)).toContain('etf-in-appendix8');
  });

  it('treats VEST as an acquisition at fair market value', () => {
    const r = ok(run([ev('P1', 'VEST', '2026-01-05', { instrument: X, quantity: '2', fmv: usd('100') })]));
    expect(r.appendix8Part1[0]?.costOriginal.amount).toBe('200.00');
    expect(r.appendix8Part1[0]?.costEur).toBe(new Dec(200).div('1.1664').toDecimalPlaces(2).toFixed(2));
    expect(r.openQuestionsUsed.map((q) => q.id)).toContain('employee-share-cost');
  });

  it('ignores sales before the tax year without needing their rates', () => {
    const r = ok(
      run([
        ev('Q1', 'BUY', '2025-12-01', { instrument: X, quantity: '2', price: usd('100'), gross: usd('200') }),
        ev('Q2', 'SELL', '2025-12-20', {
          instrument: X,
          quantity: '1',
          price: usd('100'),
          gross: usd('100'),
        }),
      ]),
    );
    expect(r.sales).toEqual([]);
    expect(r.appendix8Part1[0]?.quantity).toBe('1');
  });

  it('lets a sale before the tax year have no price: only its quantity reduces the holding', () => {
    const r = ok(
      run([
        ev('Q3', 'BUY', '2025-12-01', { instrument: X, quantity: '5', price: usd('100'), gross: usd('500') }),
        ev('Q4', 'SELL', '2025-12-20', { instrument: X, quantity: '2' }),
      ]),
    );
    expect(r.sales).toEqual([]);
    expect(r.issues).toEqual([]);
    expect(r.appendix8Part1[0]?.quantity).toBe('3');
  });

  it('still blocks a sale in the tax year without a price (missing-field)', () => {
    const noPrice = ev('Q5', 'SELL', '2026-01-12', { instrument: X, quantity: '1' });
    const r = run([
      ev('Q6', 'BUY', '2025-12-01', { instrument: X, quantity: '5', price: usd('100'), gross: usd('500') }),
      noPrice,
    ]);
    expect(r.status).toBe('blocked');
    expect(r.issues).toEqual([
      { severity: 'blocking', code: 'missing-field', source: noPrice.source, params: { field: 'price' } },
    ]);
  });

  it('still needs a price on a purchase before the tax year', () => {
    const r = run([ev('Q7', 'BUY', '2025-12-01', { instrument: X, quantity: '5' })]);
    expect(r.status).toBe('blocked');
    expect(r.issues.map((i) => i.params)).toEqual([{ field: 'price' }]);
  });
});

describe('calculate: split by ratio', () => {
  const buy30 = () =>
    ev('S1', 'BUY', '2026-01-05', { instrument: X, quantity: '30', price: usd('100'), gross: usd('3000') });
  const sell = (id: string, date: string, quantity: string) =>
    ev(id, 'SELL', date, { instrument: X, quantity, gross: usd('600') });
  const ratio = (id: string, date: string, from: string, to: string) =>
    ev(id, 'SPLIT', date, { instrument: X, splitRatio: { from, to } });

  it('multiplies the held quantity and divides the average cost per share by the ratio', () => {
    const split = ok(run([buy30(), ratio('S2', '2026-01-08', '1', '10'), sell('S3', '2026-01-12', '50')]));
    const plain = ok(run([buy30(), sell('S4', '2026-01-12', '5')]));
    expect(split.sales[0]?.cost.holdingQuantityBefore).toBe('300');
    expect(split.appendix8Part1[0]?.quantity).toBe('250');
    // The total cost is unchanged: 50 of 300 shares carry 1/6 of it, as 5 of 30 do.
    expect(split.sales[0]?.cost.eur).toBe(plain.sales[0]?.cost.eur);
    expect(
      new Dec(split.sales[0]?.cost.averageEurPerShareBefore ?? '0')
        .times(10)
        .equals(new Dec(plain.sales[0]?.cost.averageEurPerShareBefore ?? '0')),
    ).toBe(true);
  });

  it('applies a fractional ratio exactly (3 old shares become 2 new ones)', () => {
    const r = ok(run([buy30(), ratio('S5', '2026-01-08', '3', '2')]));
    expect(r.appendix8Part1[0]?.quantity).toBe('20');
  });

  it('blocks a split when nothing is held (split-mismatch)', () => {
    const split = ratio('S6', '2026-01-08', '1', '10');
    const r = run([split]);
    expect(r.status).toBe('blocked');
    expect(r.issues).toEqual([
      {
        severity: 'blocking',
        code: 'split-mismatch',
        source: split.source,
        params: { instrument: 'XXX (US0000000001)', expected: '> 0', actual: '0' },
      },
    ]);
  });

  it('blocks a ratio that is not positive (missing-field)', () => {
    const r = run([buy30(), ratio('S7', '2026-01-08', '0', '10')]);
    expect(r.issues.map((i) => i.params)).toEqual([{ field: 'splitRatio' }]);
  });

  it('puts a split before a sale on the same day, whatever the order of the events', () => {
    const r = ok(run([buy30(), sell('S8', '2026-01-08', '50'), ratio('S9', '2026-01-08', '1', '10')]));
    expect(r.appendix8Part1[0]?.quantity).toBe('250');
  });
});

const PAYER: Instrument = { symbol: 'BROKERX', name: 'Broker X', kind: 'other' };
const PAYER_IE: Instrument = { ...PAYER, country: 'IE' };
const eur = (amount: string) => ({ amount, currency: 'EUR' });

function interest(
  id: string,
  time: string,
  gross: { amount: string; currency: string },
  rest: Partial<BrokerEvent> = {},
): BrokerEvent {
  return ev(id, 'INTEREST', time, {
    instrument: PAYER,
    gross,
    interestKind: 'broker-cash',
    ...rest,
  });
}

describe('calculate: interest income (Appendix 6 code 603 and Appendix 9 Part II)', () => {
  it('sums taxable interest in euro and marks the broker-cash open question', () => {
    const r = ok(run([interest('N1', '2026-02-01', eur('0.12')), interest('N2', '2026-03-01', eur('1.50'))]));
    expect(r.appendix6.code).toBe('603');
    expect(r.appendix6.gross).toEqual({ value: '1.62', contributors: ['N1', 'N2'] });
    expect(r.appendix6.items.map((i) => [i.eventId, i.date, i.kind, i.gross.eur])).toEqual([
      ['N1', '2026-02-01', 'broker-cash', '0.12'],
      ['N2', '2026-03-01', 'broker-cash', '1.5'],
    ]);
    expect(r.appendix9Part2).toEqual([]);
    expect(r.openQuestionsUsed).toEqual([
      { id: 'broker-interest-taxable', option: 'taxable-603', eventIds: ['N1', 'N2'] },
    ]);
  });

  it('converts each payment at the BNB rate of its own date, then rounds the sum', () => {
    const r = ok(run([interest('N3', '2026-01-12', usd('1.50')), interest('N4', '2026-01-13', usd('2.00'))]));
    expect(r.appendix6.items[0]?.gross.eur.startsWith('1.28292849811837153')).toBe(true);
    expect(r.appendix6.items[0]?.gross.quote?.rate).toBe('1.1692');
    expect(r.appendix6.items[1]?.gross.eur.startsWith('1.71614896172987815')).toBe(true);
    expect(r.appendix6.gross.value).toBe('3.00');
  });

  it('marks the no-rate-day question for a payment on a day without a published rate', () => {
    const r = ok(run([interest('N5', '2026-01-10', usd('1.00'))]));
    expect(r.appendix6.items[0]?.gross.quote?.rateDate).toBe('2026-01-09');
    expect(r.openQuestionsUsed.map((q) => q.id)).toEqual(['no-rate-day', 'broker-interest-taxable']);
  });

  it('gives an Appendix 9 row with the credit capped at 10% (20% withheld)', () => {
    const r = ok(
      run([interest('N6', '2026-02-01', eur('10.00'), { instrument: PAYER_IE, taxWithheld: eur('2.00') })]),
    );
    expect(r.appendix9Part2).toHaveLength(1);
    const row = r.appendix9Part2[0];
    expect(row).toMatchObject({
      country: 'IE',
      incomeCode: '603',
      methodCode: '1',
      gross: '10.00',
      foreignTax: '2.00',
      bgTax: '1.00',
      allowedCredit: '1.00',
    });
    expect(row?.items.map((i) => i.eventId)).toEqual(['N6']);
    expect(r.appendix6.gross.value).toBe('10.00');
    expect(r.openQuestionsUsed.map((q) => q.id)).toEqual(['broker-interest-taxable', 'interest-credit-cap']);
  });

  it('allows the whole foreign tax when it is below 10% (5% withheld)', () => {
    const r = ok(
      run([interest('N7', '2026-02-01', eur('10.00'), { instrument: PAYER_IE, taxWithheld: eur('0.50') })]),
    );
    expect(r.appendix9Part2[0]).toMatchObject({ foreignTax: '0.50', bgTax: '1.00', allowedCredit: '0.50' });
  });

  it('puts only the payments with foreign tax into Appendix 9, one row per country', () => {
    const r = ok(
      run([
        interest('N8', '2026-02-01', eur('10.00'), { instrument: PAYER_IE, taxWithheld: eur('2.00') }),
        interest('N9', '2026-03-01', eur('5.00'), { instrument: PAYER_IE, taxWithheld: eur('1.00') }),
        interest('N10', '2026-04-01', eur('4.00'), { instrument: PAYER_IE, taxWithheld: eur('0') }),
      ]),
    );
    expect(r.appendix6.gross.value).toBe('19.00');
    expect(r.appendix9Part2).toHaveLength(1);
    expect(r.appendix9Part2[0]).toMatchObject({
      gross: '15.00',
      foreignTax: '3.00',
      bgTax: '1.50',
      allowedCredit: '1.50',
    });
    expect(r.appendix9Part2[0]?.items.map((i) => i.eventId)).toEqual(['N8', 'N9']);
  });

  it('needs a payer country only when foreign tax was withheld', () => {
    const withoutTax = ok(run([interest('N11', '2026-02-01', eur('1.00'))]));
    expect(withoutTax.appendix6.gross.value).toBe('1.00');
    const withTax = run([interest('N12', '2026-02-01', eur('1.00'), { taxWithheld: eur('0.20') })]);
    expect(withTax.status).toBe('blocked');
    expect(withTax.issues.map((i) => [i.code, i.params])).toEqual([
      ['missing-country', { instrument: 'BROKERX' }],
    ]);
  });

  it('marks the lending question for securities-lending income', () => {
    const r = ok(run([interest('N13', '2026-02-01', eur('0.30'), { interestKind: 'securities-lending' })]));
    expect(r.appendix6.gross.value).toBe('0.30');
    expect(r.openQuestionsUsed).toEqual([
      { id: 'lending-interest-code', option: 'code-603', eventIds: ['N13'] },
    ]);
  });

  it('ignores interest before the tax year, even without its fields', () => {
    const r = ok(
      run([
        interest('N14', '2025-12-31', usd('0.50')),
        ev('N15', 'INTEREST', '2025-06-01', {}),
        interest('N16', '2026-02-01', eur('0.12')),
      ]),
    );
    expect(r.appendix6.gross).toEqual({ value: '0.12', contributors: ['N16'] });
  });

  it('blocks interest with a missing or invalid field, naming the field', () => {
    const check = (event: BrokerEvent): string[] => {
      const r = run([event]);
      expect(r.status).toBe('blocked');
      return r.issues.map((i) => `${i.code}:${i.params['field']}`);
    };
    expect(check(interest('N17', '2026-02-01', eur('0'))).sort()).toEqual(['missing-field:gross']);
    expect(check(interest('N18', '2026-02-01', eur('-1.00')))).toEqual(['missing-field:gross']);
    expect(
      check(ev('N19', 'INTEREST', '2026-02-01', { instrument: PAYER, interestKind: 'broker-cash' })),
    ).toEqual(['missing-field:gross']);
    expect(check(interest('N20', '2026-02-01', eur('1.00'), { instrument: undefined }))).toEqual([
      'missing-field:instrument',
    ]);
    expect(check(interest('N21', '2026-02-01', eur('1.00'), { interestKind: undefined }))).toEqual([
      'missing-field:interestKind',
    ]);
    expect(check(interest('N22', '2026-02-01', eur('1.00'), { taxWithheld: eur('-0.10') }))).toEqual([
      'missing-field:taxWithheld',
    ]);
    expect(check(interest('N23', '2026-02-01', eur('1.00'), { taxWithheld: usd('0.10') }))).toEqual([
      'missing-field:taxWithheld',
    ]);
  });

  it('blocks when the rate of the payment day is missing', () => {
    const r = run([interest('N24', '2026-03-01', usd('1.00'))]);
    expect(r.status).toBe('blocked');
    expect(r.issues.map((i) => i.code)).toEqual(['missing-rate']);
  });
});

describe('requiredRates', () => {
  it('lists foreign currencies for every year from the first event to the tax year', () => {
    const needs = requiredRates(
      [
        ev('R1', 'BUY', '2024-05-01', { instrument: X, quantity: '1', gross: usd('100') }),
        ev('R2', 'BUY', '2025-05-01', {
          instrument: X,
          quantity: '1',
          gross: { amount: '1', currency: 'EUR' },
        }),
        ev('R3', 'BUY', '2025-05-01', {
          instrument: X,
          quantity: '1',
          gross: { amount: '1', currency: 'BGN' },
        }),
      ],
      2026,
    );
    expect(needs).toEqual([
      { currency: 'USD', year: 2024 },
      { currency: 'USD', year: 2025 },
      { currency: 'USD', year: 2026 },
    ]);
  });
});

// A euro account buying a US share: the price is in dollars, the broker's conversion fee in euro.
describe('calculate: a purchase fee in another currency than the price', () => {
  const buy = (id: string, date: string, rest: Partial<BrokerEvent> = {}) =>
    ev(id, 'BUY', date, {
      instrument: X,
      quantity: '2',
      gross: usd('200'),
      fees: { amount: '0.30', currency: 'EUR' },
      ...rest,
    });

  it('takes the euro fee as it is and shows it in dollars in the original cost', () => {
    const r = ok(run([buy('F1', '2026-01-05')]));
    const holding = r.appendix8Part1[0];
    // 200 / 1.1664 + 0.30 = 171.77
    expect(holding?.costEur).toBe('171.77');
    // 0.30 EUR × 1.1664 = 0.35 USD
    expect(holding?.costOriginal).toEqual({ amount: '200.35', currency: 'USD' });
    expect(holding?.lots[0]?.convertedFee).toEqual({
      fee: { amount: '0.30', currency: 'EUR' },
      amount: '0.35',
    });
    expect(r.openQuestionsUsed.map((u) => u.id)).toContain('fee-other-currency');
  });

  it('goes through the leva before 2026', () => {
    const r = ok(run([buy('F2', '2025-12-01')]));
    // 0.30 EUR × 1.95583 / 1.6794 = 0.35 USD
    expect(r.appendix8Part1[0]?.costOriginal).toEqual({ amount: '200.35', currency: 'USD' });
  });

  it('adds to a holding bought before with a fee in dollars, and sells from it', () => {
    const r = ok(
      run([
        buy('F3', '2026-01-05', { fees: usd('1') }),
        buy('F4', '2026-01-06'),
        ev('F5', 'SELL', '2026-01-12', {
          instrument: X,
          quantity: '4',
          gross: usd('500'),
          fees: { amount: '0.50', currency: 'EUR' },
        }),
      ]),
    );
    // (201 / 1.1664) + (200 / 1.1707 + 0.30) = 343.46; 500 / 1.1692 − 0.50 = 427.14
    expect(r.sales[0]?.cost.eur).toBe('343.46');
    expect(r.sales[0]?.salePrice.eur).toBe('427.14');
  });
});

describe('calculate: one security bought in two currencies', () => {
  const eur = (amount: string) => ({ amount, currency: 'EUR' });
  // Made-up rates: pounds per euro in 2026, only up to 8 January.
  const gbp2026 = {
    source: 'BNB' as const,
    currency: 'GBP',
    year: 2026,
    regime: 'EUR' as const,
    unit: 1,
    through: '2026-01-08',
    rates: { '2026-01-05': '0.8700', '2026-01-06': '0.8667' },
  };
  const rates = new RateTable([usd2025, usd2026, gbp2026]);
  const runMixed = (events: BrokerEvent[]) => ok(calculate({ events, taxYear: 2026, rates }));
  const buy = (id: string, date: string, quantity: string, gross: Money, rest: Partial<BrokerEvent> = {}) =>
    ev(id, 'BUY', date, { instrument: X, quantity, gross, ...rest });
  const used = (r: ReturnType<typeof runMixed>) =>
    r.openQuestionsUsed.find((u) => u.id === 'mixed-currency-cost');

  it('shows the holding in the currency of its first purchase', () => {
    const r = runMixed([buy('N1', '2026-01-05', '2', usd('200')), buy('N2', '2026-01-06', '1', eur('90'))]);
    const [holding] = r.appendix8Part1;
    // 90 EUR × 1.1707 = 105.36 USD, so 200 + 105.36 = 305.36 USD
    expect(holding?.costOriginal).toEqual({ amount: '305.36', currency: 'USD' });
    // In euro nothing changes: 200 / 1.1664 + 90 = 261.47
    expect(holding?.costEur).toBe('261.47');
    expect(holding?.lots.map((l) => [l.costOriginal, l.convertedCost])).toEqual([
      [usd('200'), undefined],
      [eur('90'), usd('105.36')],
    ]);
    expect(used(r)).toEqual({
      id: 'mixed-currency-cost',
      option: 'first-purchase-currency',
      eventIds: ['N2'],
    });
  });

  it('goes through the leva for a lot before 2026', () => {
    const r = runMixed([buy('N3', '2025-12-01', '1', eur('90')), buy('N4', '2025-12-02', '1', usd('100'))]);
    const [holding] = r.appendix8Part1;
    // 100 USD × 1.68403 / 1.95583 = 86.10 EUR, so 90 + 86.10 = 176.10 EUR
    expect(holding?.costOriginal).toEqual({ amount: '176.10', currency: 'EUR' });
    // 90 EUR → 176.02 BGN → 89.998 EUR; 100 USD → 168.40 BGN → 86.102 EUR; together 176.10
    expect(holding?.costEur).toBe('176.10');
    expect(holding?.lots[1]?.convertedCost).toEqual(eur('86.1'));
  });

  it('converts a fee in a third currency to the price currency, and the whole purchase from there', () => {
    const r = runMixed([
      buy('N5', '2026-01-05', '2', usd('200')),
      buy('N6', '2026-01-06', '1', eur('90'), { fees: { amount: '2', currency: 'GBP' } }),
    ]);
    const [holding] = r.appendix8Part1;
    // 2 GBP / 0.8667 = 2.31 EUR; 92.31 EUR × 1.1707 = 108.07 USD; 200 + 108.07 = 308.07 USD
    expect(holding?.lots[1]?.costOriginal).toEqual(eur('92.31'));
    expect(holding?.lots[1]?.convertedCost).toEqual(usd('108.07'));
    expect(holding?.costOriginal).toEqual({ amount: '308.07', currency: 'USD' });
    // 200 / 1.1664 + 90 + 2 / 0.8667 = 263.78
    expect(holding?.costEur).toBe('263.78');
  });

  it('takes a later sale from both purchases at the average', () => {
    const r = runMixed([
      buy('N7', '2026-01-05', '2', usd('200')),
      buy('N8', '2026-01-06', '1', eur('90')),
      ev('N9', 'SELL', '2026-01-12', { instrument: X, quantity: '1', gross: usd('130') }),
    ]);
    // A third leaves: 261.4678 / 3 = 87.16 EUR of cost.
    expect(r.sales[0]?.cost.eur).toBe('87.16');
    const [holding] = r.appendix8Part1;
    // Two thirds stay: 305.36 × 2/3 = 203.57 USD and 261.4678 × 2/3 = 174.31 EUR
    expect(holding?.costOriginal).toEqual({ amount: '203.57', currency: 'USD' });
    expect(holding?.costEur).toBe('174.31');
  });

  it('starts again in the new currency after everything is sold, with no open question', () => {
    const r = runMixed([
      buy('N10', '2026-01-05', '2', usd('200')),
      ev('N11', 'SELL', '2026-01-06', { instrument: X, quantity: '2', gross: usd('230') }),
      buy('N12', '2026-01-07', '1', eur('90')),
    ]);
    const [holding] = r.appendix8Part1;
    expect(holding?.costOriginal).toEqual({ amount: '90.00', currency: 'EUR' });
    expect(holding?.lots[0]?.convertedCost).toBeUndefined();
    expect(used(r)).toBeUndefined();
  });

  it('stops when there is no rate for the currency of the holding that day', () => {
    const r = calculate({
      events: [
        buy('N13', '2026-01-06', '1', { amount: '80', currency: 'GBP' }),
        buy('N14', '2026-01-12', '1', eur('90')),
      ],
      taxYear: 2026,
      rates,
    });
    expect(r.status).toBe('blocked');
    expect(r.issues.map((i) => [i.code, i.params])).toEqual([
      ['rates-not-yet-loaded', { currency: 'GBP', date: '2026-01-12', through: '2026-01-08' }],
    ]);
  });
});
