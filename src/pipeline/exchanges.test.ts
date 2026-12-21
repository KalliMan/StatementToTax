import { describe, expect, it } from 'vitest';
import { compute, prepare } from './index';
import type { ManualEntry } from '../brokers/manual';

// Made-up files: euro pairs only, so no exchange rate is involved.
const binance = [
  'User_ID,UTC_Time,Account,Operation,Coin,Change,Remark',
  '1,2026-02-01 10:00:00,Spot,Transaction Spend,EUR,-1000,',
  '1,2026-02-01 10:00:00,Spot,Transaction Buy,BTC,0.05,',
  '1,2026-02-01 10:00:00,Spot,Transaction Fee,BTC,-0.0001,',
  '1,2026-06-20 08:00:00,Spot,Withdraw,BTC,-0.0499,',
].join('\n');
const kucoinDeposits = [
  'UID,Account Type,Time(UTC+02:00),Coin,Amount,Fee,Hash,Deposit Address,Transfer Network,Status,Remarks',
  '7,Funding,2026-06-20 12:00:00,BTC,0.0498,0,h1,addr,BTC,SUCCESS,',
].join('\n');
const kucoinSpot = [
  'UID,Account Type,Order ID,Order Time(UTC+02:00),Symbol,Side,Order Type,Order Price,Order Amount,Avg. Filled Price,Filled Amount,Filled Volume,Filled Volume (USDT),Filled Time(UTC+02:00),Fee,Fee Currency,Tax,Status',
  '7,Trade,K1,2026-07-01 10:00:00,BTC-EUR,sell,limit,1,0.0498,1,0.0498,1500,1,2026-07-01 10:00:00,1.5,EUR,0,DONE',
].join('\n');
const enc = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) });
const files = [
  enc('binance.csv', binance),
  enc('kucoin-deposits.csv', kucoinDeposits),
  enc('kucoin-spot.csv', kucoinSpot),
];

describe('Binance and KuCoin through the pipeline', () => {
  it('recognises both exchanges and asks whether the withdrawal and the deposit are the same coins', async () => {
    const prepared = prepare(files, 2026);
    expect(prepared.files.map((f) => [f.brokerId, f.kind])).toEqual([
      ['binance', 'transaction-history'],
      ['kucoin', 'deposits'],
      ['kucoin', 'spot-orders'],
    ]);
    const outcome = await compute(prepared, { countries: {} });
    expect(outcome.status).toBe('needs-input');
    if (outcome.status !== 'needs-input') return;
    expect(outcome.transferQuestions?.map((q) => [q.outQuantity, q.inQuantity])).toEqual([
      ['0.0499', '0.0498'],
    ]);
  });

  it('same coins: one pool across both exchanges, the network fee keeps its cost', async () => {
    const prepared = prepare(files, 2026);
    const id = prepared.transferCandidates?.[0]?.id as string;
    const outcome = await compute(prepared, { countries: {}, transfers: { [id]: 'same-coins' } });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    // 0.0499 BTC cost €1,000; 0.0001 BTC lost on the way, so 0.0498 BTC sold carries the whole €1,000.
    const a = outcome.result.appendix5Crypto;
    expect([a.salePrice.value, a.acquisitionCost.value, a.profit.value]).toEqual([
      '1498.50',
      '1000.00',
      '498.50',
    ]);
    expect(outcome.result.cryptoHoldings).toEqual([]);
  });

  it('separate: the deposit needs its cost from the user, then counts as a purchase', async () => {
    const prepared = prepare(files, 2026);
    const id = prepared.transferCandidates?.[0]?.id as string;
    const answers = { countries: {}, transfers: { [id]: 'separate' as const } };
    const asked = await compute(prepared, answers);
    expect(asked.status).toBe('needs-input');
    if (asked.status !== 'needs-input') return;
    const question = asked.valueQuestions?.[0];
    expect(question?.kind).toBe('deposit');
    const outcome = await compute(prepared, {
      ...answers,
      cryptoValues: { [question?.id as string]: '900' },
    });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    expect(outcome.result.appendix5Crypto.acquisitionCost.value).toBe('900.00');
    expect(outcome.result.cryptoTransfersOut.map((t) => t.quantity)).toEqual(['0.0499']);
  });

  it('a crypto opening balance from manual entry joins the same coin of the exchange files', async () => {
    const entry: ManualEntry = {
      id: 'm1',
      kind: 'lot',
      label: 'eth',
      country: '',
      instrumentKind: 'crypto',
      date: '2025-12-31',
      currency: 'EUR',
      quantity: '1',
      totalCost: '2000',
    };
    const sale = [
      kucoinSpot.split('\n')[0],
      '7,Trade,K2,2026-07-01 10:00:00,ETH-EUR,sell,limit,1,0.5,1,0.5,1500,1,2026-07-01 10:00:00,0,EUR,0,DONE',
    ].join('\n');
    const outcome = await compute(prepare([enc('spot.csv', sale)], 2026, [entry]), { countries: {} });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    expect(outcome.result.appendix5Crypto.acquisitionCost.value).toBe('1000.00');
  });
});
