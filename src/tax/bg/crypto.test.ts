import { describe, expect, it } from 'vitest';
import type { BrokerEvent, EventType, Instrument } from '../../core/events';
import { calculate } from './calculate';
import type { CalcResult } from './results';
import { testRateTable } from './testRates';

const BTC: Instrument = { symbol: 'CRYPTO:BTC', name: 'BTC', kind: 'crypto' };
const MATIC: Instrument = { symbol: 'CRYPTO:MATIC', name: 'MATIC', kind: 'crypto' };
const POL: Instrument = { symbol: 'CRYPTO:POL', name: 'POL', kind: 'crypto' };
const SHARE: Instrument = { symbol: 'XXX', isin: 'US0000000001', country: 'US', name: 'X Corp' };

const eur = (amount: string) => ({ amount, currency: 'EUR' });
let row = 0;

function ev(id: string, type: EventType, time: string, rest: Partial<BrokerEvent> = {}): BrokerEvent {
  row += 1;
  return { id, source: { broker: 'test', file: 'crypto.csv', row }, type, time, ...rest };
}

function run(events: BrokerEvent[]): CalcResult {
  return calculate({ events, taxYear: 2026, rates: testRateTable() });
}

function ok(result: CalcResult) {
  if (result.status !== 'ok') throw new Error(`Expected ok, got ${JSON.stringify(result.issues)}`);
  return result;
}

describe('crypto sales (code 5082)', () => {
  const trades = (): BrokerEvent[] => [
    ev('b1', 'BUY', '2026-02-02', { instrument: BTC, quantity: '0.5', gross: eur('10000'), fees: eur('15') }),
    ev('b2', 'BUY', '2026-02-03', { instrument: BTC, quantity: '0.5', gross: eur('20000'), fees: eur('30') }),
    ev('s1', 'SELL', '2026-03-01', {
      instrument: BTC,
      quantity: '0.4',
      gross: eur('18000'),
      fees: eur('20'),
    }),
  ];

  it('works out the hand example: fees add to cost and reduce the sale price', () => {
    const r = ok(run(trades()));
    expect(r.appendix5Crypto.code).toBe('5082');
    expect(r.appendix5Crypto.salePrice.value).toBe('17980.00');
    expect(r.appendix5Crypto.acquisitionCost.value).toBe('12018.00');
    expect(r.appendix5Crypto.profit.value).toBe('5962.00');
    expect(r.appendix5Crypto.loss.value).toBe('0.00');
    expect(r.appendix5.code).toBe('508');
    expect(r.appendix5.salePrice.value).toBe('0.00');
    expect(r.sales).toHaveLength(1);
  });

  it('lists the rest as a crypto holding, outside Appendix 8 Part I', () => {
    const r = ok(run(trades()));
    expect(r.appendix8Part1).toEqual([]);
    expect(r.cryptoHoldings).toHaveLength(1);
    const [h] = r.cryptoHoldings;
    expect(h?.coin).toBe('BTC');
    expect(h?.quantity).toBe('0.6');
    expect(h?.costEur).toBe('18027.00');
    expect(h?.averageEur).toBe('30045');
  });

  it('records the crypto open questions that affected the numbers', () => {
    const r = ok(run(trades()));
    const ids = r.openQuestionsUsed.map((u) => u.id);
    expect(ids).toEqual(
      expect.arrayContaining(['sale-fees', 'crypto-cost-method', 'crypto-holdings-declaration']),
    );
    expect(ids).not.toContain('crypto-rewards');
  });

  it('keeps a share gain and a crypto loss apart in the rows but in one set of sums', () => {
    const r = ok(
      run([
        ev('x1', 'BUY', '2026-01-05', { instrument: SHARE, quantity: '1', gross: eur('100') }),
        ev('x2', 'SELL', '2026-01-06', { instrument: SHARE, quantity: '1', gross: eur('300') }),
        ev('c1', 'BUY', '2026-01-05', { instrument: BTC, quantity: '1', gross: eur('1000') }),
        ev('c2', 'SELL', '2026-01-06', { instrument: BTC, quantity: '1', gross: eur('900') }),
      ]),
    );
    expect(r.appendix5.profit.value).toBe('200.00');
    expect(r.appendix5.loss.value).toBe('0.00');
    expect(r.appendix5Crypto.profit.value).toBe('0.00');
    expect(r.appendix5Crypto.loss.value).toBe('100.00');
  });

  it('stops when more coins are sold than were bought', () => {
    const r = run([ev('s1', 'SELL', '2026-03-01', { instrument: BTC, quantity: '1', gross: eur('900') })]);
    expect(r.status).toBe('blocked');
    expect(r.status === 'blocked' && r.issues[0]?.code).toBe('holding-negative');
  });

  it('accepts leva and euro purchases of one coin in the same holding', () => {
    const r = ok(
      run([
        ev('b1', 'BUY', '2025-06-02', {
          instrument: BTC,
          quantity: '1',
          gross: { amount: '1955.83', currency: 'BGN' },
        }),
        ev('b2', 'BUY', '2026-02-02', { instrument: BTC, quantity: '1', gross: eur('1000') }),
      ]),
    );
    expect(r.cryptoHoldings[0]?.costEur).toBe('2000.00');
  });
});

describe('crypto rewards', () => {
  it('enter at cost 0 and are taxed in full on sale', () => {
    const r = ok(
      run([
        ev('w1', 'REWARD', '2026-02-02', { instrument: BTC, quantity: '2' }),
        ev('s1', 'SELL', '2026-03-01', { instrument: BTC, quantity: '2', gross: eur('50') }),
      ]),
    );
    expect(r.appendix5Crypto.acquisitionCost.value).toBe('0.00');
    expect(r.appendix5Crypto.profit.value).toBe('50.00');
    expect(r.cryptoRewards).toHaveLength(1);
    expect(r.openQuestionsUsed.map((u) => u.id)).toContain('crypto-rewards');
  });

  it('lower the average cost of a holding that has bought coins', () => {
    const r = ok(
      run([
        ev('b1', 'BUY', '2026-02-01', { instrument: BTC, quantity: '1', gross: eur('100') }),
        ev('w1', 'REWARD', '2026-02-02', { instrument: BTC, quantity: '1' }),
      ]),
    );
    expect(r.cryptoHoldings[0]?.averageEur).toBe('50');
  });
});

describe('crypto transfers and migrations', () => {
  it('a transfer out removes coins at average cost, with no sale', () => {
    const r = ok(
      run([
        ev('b1', 'BUY', '2026-02-01', { instrument: BTC, quantity: '2', gross: eur('200') }),
        ev('t1', 'TRANSFER_OUT', '2026-02-05', { instrument: BTC, quantity: '0.5' }),
      ]),
    );
    expect(r.sales).toHaveLength(0);
    expect(r.cryptoTransfersOut).toEqual([
      expect.objectContaining({ eventId: 't1', coin: 'BTC', quantity: '0.5', costEur: '50.00' }),
    ]);
    expect(r.cryptoHoldings[0]?.quantity).toBe('1.5');
    expect(r.cryptoHoldings[0]?.costEur).toBe('150.00');
    expect(r.openQuestionsUsed.map((u) => u.id)).toContain('crypto-transfer-out');
  });

  it('a transfer out of a share is still not understood', () => {
    const r = run([
      ev('b1', 'BUY', '2026-02-01', { instrument: SHARE, quantity: '2', gross: eur('200') }),
      ev('t1', 'TRANSFER_OUT', '2026-02-05', { instrument: SHARE, quantity: '1' }),
    ]);
    expect(r.status).toBe('blocked');
  });

  it('a rename moves quantity and cost to the new ticker without a sale', () => {
    const r = ok(
      run([
        ev('b1', 'BUY', '2026-02-01', { instrument: MATIC, quantity: '100', gross: eur('60') }),
        ev('m1', 'TOKEN_MIGRATION', '2026-02-10', {
          instrument: MATIC,
          quantity: '100',
          migrateTo: { instrument: POL, quantity: '100' },
        }),
        ev('s1', 'SELL', '2026-03-01', { instrument: POL, quantity: '40', gross: eur('40') }),
      ]),
    );
    expect(r.appendix5Crypto.acquisitionCost.value).toBe('24.00');
    expect(r.appendix5Crypto.profit.value).toBe('16.00');
    expect(r.cryptoHoldings.map((h) => h.coin)).toEqual(['POL']);
    expect(r.openQuestionsUsed.map((u) => u.id)).toContain('crypto-token-migration');
  });
});
