import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import { RateTable } from '../../rates/RateTable';
import { applyTransfers, findTransferCandidates } from '../../pipeline/transfers';
import { calculate } from './calculate';
import { valueCryptoAmounts } from './valueCrypto';

// Made-up rate for the worked examples of step 14 and step 15: 1 EUR = 1.0800 USD on 2 March 2026.
const rates = new RateTable([
  {
    source: 'BNB',
    currency: 'USD',
    year: 2026,
    regime: 'EUR',
    unit: 1,
    rates: { '2026-03-02': '1.0800' },
  },
]);

const coin = (c: string) => ({ symbol: `CRYPTO:${c}`, name: c, kind: 'crypto' as const });
let row = 0;
const ev = (e: Omit<BrokerEvent, 'id' | 'source'> & { id?: string; file?: string }): BrokerEvent => {
  row += 1;
  const { file = 'binance.csv', id, ...rest } = e;
  return { id: id ?? `t:${row}`, source: { broker: 'test', file, row }, ...rest };
};

/** Opening balance, then the USDT → ETH trade with the fee in ETH (step 14 example, steps 1 and 2). */
function usdtToEth(): BrokerEvent[] {
  return [
    ev({
      type: 'BUY',
      time: '2026-03-01',
      instrument: coin('USDT'),
      quantity: '2000',
      gross: { amount: '1850.00', currency: 'EUR' },
      file: '',
    }),
    ev({
      type: 'SELL',
      time: '2026-03-02T10:00:00Z',
      instrument: coin('USDT'),
      quantity: '2000',
      gross: { amount: '2000', currency: 'USDT', asset: 'crypto' },
      tradeId: 'trade-1',
    }),
    ev({
      type: 'BUY',
      time: '2026-03-02T10:00:00Z',
      instrument: coin('ETH'),
      quantity: '0.999',
      gross: { amount: '2000', currency: 'USDT', asset: 'crypto' },
      tradeId: 'trade-1',
    }),
  ];
}

function run(events: BrokerEvent[], values: Record<string, string> = {}) {
  const valued = valueCryptoAmounts(events, values);
  const result = calculate({ events: valued.events, taxYear: 2026, rates });
  return { valued, result };
}

describe('crypto from exchanges (step 14 and 15 worked examples)', () => {
  it('step 14: stablecoin at par, fee in the coin received, a later sale on a euro pair', () => {
    const events = [
      ...usdtToEth(),
      ev({
        type: 'SELL',
        time: '2026-03-03T10:00:00Z',
        instrument: coin('ETH'),
        quantity: '0.5',
        gross: { amount: '1100.00', currency: 'EUR' },
        fees: { amount: '1.10', currency: 'EUR' },
      }),
    ];
    const { valued, result } = run(events);
    expect(valued.questions).toEqual([]);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.sales.map((s) => [s.instrument.name, s.salePrice.eur, s.cost.eur, s.gain])).toEqual([
      ['USDT', '1851.85', '1850.00', '1.85'],
      ['ETH', '1098.90', '926.85', '172.05'],
    ]);
    const a = result.appendix5Crypto;
    expect([a.salePrice.value, a.acquisitionCost.value, a.profit.value, a.loss.value]).toEqual([
      '2950.75',
      '2776.85',
      '173.90',
      '0.00',
    ]);
    expect(valued.uses.map((u) => u.id)).toEqual(['crypto-stablecoin-par']);
  });

  it('step 15: a withdrawal and a deposit between exchanges are paired; the network fee keeps its cost', () => {
    const events = [
      ...usdtToEth(),
      ev({
        type: 'TRANSFER_OUT',
        time: '2026-03-02T12:00:00Z',
        instrument: coin('ETH'),
        quantity: '0.999',
      }),
      ev({
        type: 'TRANSFER_IN',
        time: '2026-03-02T14:00:00Z',
        instrument: coin('ETH'),
        quantity: '0.998',
        file: 'kucoin-deposits.csv',
      }),
      ev({
        type: 'SELL',
        time: '2026-03-03T10:00:00Z',
        instrument: coin('ETH'),
        quantity: '0.5',
        gross: { amount: '1100.00', currency: 'EUR' },
        fees: { amount: '1.10', currency: 'EUR' },
        file: 'kucoin-spot.csv',
      }),
    ];
    const candidates = findTransferCandidates(events);
    expect(candidates).toHaveLength(1);
    const id = candidates[0]?.id as string;
    const paired = applyTransfers(events, candidates, { countries: {}, transfers: { [id]: 'same-coins' } });
    const { result } = run(paired);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const a = result.appendix5Crypto;
    expect([a.salePrice.value, a.acquisitionCost.value, a.profit.value]).toEqual([
      '2950.75',
      '2777.78',
      '172.97',
    ]);
    expect(result.cryptoTransfersOut).toEqual([]);
    expect(result.openQuestionsUsed.map((u) => u.id)).toContain('crypto-network-fee');

    // Separated: the deposit has no cost, so it becomes a question and the engine never sees it as free coins.
    const separate = applyTransfers(events, candidates, { countries: {}, transfers: { [id]: 'separate' } });
    const valued = valueCryptoAmounts(separate);
    expect(valued.questions.map((q) => [q.kind, q.received])).toEqual([
      ['deposit', [{ coin: 'ETH', quantity: '0.998' }]],
    ]);
    expect(valued.unanswered).toHaveLength(1);
    const blocked = calculate({ events: valued.events, taxYear: 2026, rates });
    expect(blocked.status === 'blocked' && blocked.issues.map((i) => i.code)).toContain('crypto-transfer-in');
  });

  it('does not pair a deposit larger than the withdrawal, too late, or with two candidates', () => {
    const out = ev({
      type: 'TRANSFER_OUT',
      time: '2026-03-02T12:00:00Z',
      instrument: coin('BTC'),
      quantity: '1',
    });
    const big = ev({
      type: 'TRANSFER_IN',
      time: '2026-03-02T13:00:00Z',
      instrument: coin('BTC'),
      quantity: '1.1',
      file: 'b.csv',
    });
    const late = ev({
      type: 'TRANSFER_IN',
      time: '2026-03-06T13:00:00Z',
      instrument: coin('BTC'),
      quantity: '1',
      file: 'b.csv',
    });
    expect(findTransferCandidates([out, big, late])).toEqual([]);
    const a = ev({
      type: 'TRANSFER_IN',
      time: '2026-03-02T13:00:00Z',
      instrument: coin('BTC'),
      quantity: '0.999',
      file: 'b.csv',
    });
    const b = ev({
      type: 'TRANSFER_IN',
      time: '2026-03-02T14:00:00Z',
      instrument: coin('BTC'),
      quantity: '0.995',
      file: 'c.csv',
    });
    expect(findTransferCandidates([out, a, b])).toEqual([]);
    expect(findTransferCandidates([out, a])).toHaveLength(1);
  });

  it('a fee in a third coin leaves at average cost and is added to the trade; no gain on it', () => {
    const events = [
      ev({
        type: 'BUY',
        time: '2026-03-01',
        instrument: coin('BNB'),
        quantity: '1',
        gross: { amount: '500.00', currency: 'EUR' },
      }),
      ev({
        type: 'BUY',
        time: '2026-03-01',
        instrument: coin('BTC'),
        quantity: '1',
        gross: { amount: '1000.00', currency: 'EUR' },
      }),
      ev({
        type: 'SELL',
        time: '2026-03-02T10:00:00Z',
        instrument: coin('BTC'),
        quantity: '0.5',
        gross: { amount: '700.00', currency: 'EUR' },
        feeCoin: { instrument: coin('BNB'), quantity: '0.01' },
      }),
    ];
    const { result } = run(events);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    const [sale] = result.sales;
    expect([sale?.salePrice.eur, sale?.cost.eur, sale?.gain, sale?.feeCoin?.costEur]).toEqual([
      '695.00',
      '500.00',
      '195.00',
      '5',
    ]);
    expect(result.cryptoHoldings.find((h) => h.coin === 'BNB')).toMatchObject({
      quantity: '0.99',
      costEur: '495.00',
    });
    expect(result.openQuestionsUsed.map((u) => u.id)).toContain('crypto-fee-coin');
  });

  it('a trade with no fiat or stablecoin side waits for the user and splits the value between the legs', () => {
    const events = [
      ev({
        type: 'BUY',
        time: '2026-03-01',
        instrument: coin('BTC'),
        quantity: '1',
        gross: { amount: '40000', currency: 'EUR' },
      }),
      ev({
        type: 'BUY',
        time: '2026-03-01',
        instrument: coin('LTC'),
        quantity: '10',
        gross: { amount: '500', currency: 'EUR' },
      }),
      // Dust-like conversion: 0.1 BTC and 10 LTC → 3 BNB, one question for the whole trade.
      ev({
        type: 'SELL',
        time: '2026-03-02T10:00:00Z',
        instrument: coin('BTC'),
        quantity: '0.1',
        gross: { amount: '2', currency: 'BNB', asset: 'crypto' },
        tradeId: 'dust',
      }),
      ev({
        type: 'SELL',
        time: '2026-03-02T10:00:00Z',
        instrument: coin('LTC'),
        quantity: '10',
        gross: { amount: '1', currency: 'BNB', asset: 'crypto' },
        tradeId: 'dust',
      }),
      ev({
        type: 'BUY',
        time: '2026-03-02T10:00:00Z',
        instrument: coin('BNB'),
        quantity: '3',
        gross: { amount: '3', currency: 'BNB', asset: 'crypto' },
        tradeId: 'dust',
      }),
    ];
    const asked = valueCryptoAmounts(events);
    expect(asked.questions).toHaveLength(1);
    expect(asked.questions[0]).toMatchObject({
      id: 'dust',
      kind: 'trade',
      given: [
        { coin: 'BTC', quantity: '0.1' },
        { coin: 'LTC', quantity: '10' },
      ],
      received: [{ coin: 'BNB', quantity: '3' }],
    });
    expect(asked.unanswered).toEqual(['dust']);
    // Unanswered, the engine refuses the coin-priced amounts rather than guess.
    const blocked = calculate({ events: asked.events, taxYear: 2026, rates });
    expect(blocked.status === 'blocked' && blocked.issues[0]?.code).toBe('crypto-not-valued');

    const { result } = run(events, { dust: '4500' });
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.sales.map((s) => [s.instrument.name, s.salePrice.eur, s.cost.eur])).toEqual([
      ['BTC', '3000.00', '4000.00'],
      ['LTC', '1500.00', '500.00'],
    ]);
    expect(result.cryptoHoldings.find((h) => h.coin === 'BNB')?.costEur).toBe('4500.00');
  });
});
