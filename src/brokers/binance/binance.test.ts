import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import type { DetectedFile, ReaderOutput } from '../types';
import { binance } from './index';

const H = 'User_ID,UTC_Time,Account,Operation,Coin,Change,Remark';
const U = '11111';
const row = (time: string, op: string, coin: string, change: string, account = 'Spot', user = U): string =>
  `${user},${time},${account},${op},${coin},${change},`;
const csv = (...rows: string[]): string => [H, ...rows].join('\n') + '\n';

function detected(name: string, text: string): DetectedFile {
  const bytes = new TextEncoder().encode(text);
  const kind = binance.detect({ name, bytes, text });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text, brokerId: 'binance', kind };
}
function read(...texts: string[]): ReaderOutput {
  return binance.read(
    texts.map((t, i) => detected(`h${i + 1}.csv`, t)),
    { taxYear: 2026 },
  );
}
const T = '2026-03-05 10:00:00';
const ev = (out: ReaderOutput, type: string): BrokerEvent => {
  const e = out.events.find((x) => x.type === type);
  if (!e) throw new Error(`no ${type}`);
  return e;
};
const codes = (out: ReaderOutput): string[] => out.issues.map((i) => i.code);

describe('Binance detection', () => {
  const detect = (text: string | null): string | null =>
    binance.detect({ name: 'x.csv', bytes: new Uint8Array(), text });
  it('accepts both header variants', () => {
    expect(detect(H + '\n')).toBe('transaction-history');
    expect(detect('UTC_Time,Account,Operation,Coin,Change,Remark\n')).toBe('transaction-history');
  });
  it('rejects other text', () => {
    expect(detect('a,b\n1,2\n')).toBeNull();
    expect(detect(null)).toBeNull();
  });
});

describe('Binance trades', () => {
  it('USDT → ETH with the fee in ETH', () => {
    const out = read(
      csv(
        row(T, 'Transaction Buy', 'ETH', '1'),
        row(T, 'Transaction Spend', 'USDT', '-2000'),
        row(T, 'Transaction Fee', 'ETH', '-0.001'),
      ),
    );
    expect(out.issues).toEqual([]);
    const sell = ev(out, 'SELL');
    const buy = ev(out, 'BUY');
    expect(sell.instrument?.symbol).toBe('CRYPTO:USDT');
    expect(sell.quantity).toBe('2000');
    expect(sell.gross).toEqual({ amount: '2000', currency: 'USDT', asset: 'crypto' });
    expect(buy.quantity).toBe('0.999');
    expect(buy.gross).toEqual(sell.gross);
    expect(buy.tradeId).toBe(sell.tradeId);
    expect(sell.tradeId).toBe('binance:h1.csv:2');
    expect(sell.id).toBe('binance:h1.csv:3');
    expect(buy.id).toBe('binance:h1.csv:2');
    expect(sell.time).toBe('2026-03-05T10:00:00Z');
    expect(out.rowCounts).toEqual({ 'h1.csv': 3 });
  });

  it('BTC sold for EUR with an EUR fee: only a SELL', () => {
    const out = read(
      csv(
        row(T, 'Transaction Sold', 'BTC', '-0.5'),
        row(T, 'Transaction Revenue', 'EUR', '10000'),
        row(T, 'Transaction Fee', 'EUR', '-10'),
      ),
    );
    expect(out.issues).toEqual([]);
    expect(out.events).toHaveLength(1);
    const sell = ev(out, 'SELL');
    expect(sell.quantity).toBe('0.5');
    expect(sell.gross).toEqual({ amount: '10000', currency: 'EUR' });
    expect(sell.fees).toEqual({ amount: '10', currency: 'EUR' });
    expect(sell.tradeId).toBeUndefined();
  });

  it('fee in BNB as a third coin → feeCoin on the SELL', () => {
    const out = read(
      csv(
        row(T, 'Transaction Buy', 'ETH', '1'),
        row(T, 'Transaction Spend', 'USDT', '-2000'),
        row(T, 'Transaction Fee', 'BNB', '-0.01'),
      ),
    );
    expect(ev(out, 'SELL').feeCoin).toEqual({
      instrument: { symbol: 'CRYPTO:BNB', name: 'BNB', kind: 'crypto' },
      quantity: '0.01',
    });
  });

  it('old operation names', () => {
    const out = read(
      csv(row(T, 'Buy', 'eth', '1'), row(T, 'Sell', 'usdt', '-2000'), row(T, 'Fee', 'ETH', '-0.001')),
    );
    expect(out.issues).toEqual([]);
    expect(ev(out, 'BUY').quantity).toBe('0.999');
  });

  it('works for the file without User_ID', () => {
    const text =
      'UTC_Time,Account,Operation,Coin,Change,Remark\n' +
      `${T},Spot,Buy,ETH,1,\n${T},Spot,Sell,USDT,-2000,\n`;
    const out = read(text);
    expect(out.issues).toEqual([]);
    expect(out.events).toHaveLength(2);
  });

  it('two pairs in one second are ambiguous', () => {
    const out = read(
      csv(
        row(T, 'Buy', 'ETH', '1'),
        row(T, 'Sell', 'USDT', '-2000'),
        row(T, 'Buy', 'SOL', '5'),
        row(T, 'Sell', 'BTC', '-0.1'),
      ),
    );
    expect(out.events).toEqual([]);
    expect(out.issues).toHaveLength(1);
    expect(out.issues[0]).toMatchObject({ code: 'binance-trade-ambiguous', source: { row: 2 } });
    expect(out.issues[0]?.params).toEqual({ time: T });
  });

  it('two fills of one pair in a second are summed', () => {
    const out = read(
      csv(
        row(T, 'Buy', 'ETH', '1'),
        row(T, 'Sell', 'USDT', '-2000'),
        row(T, 'Buy', 'ETH', '0.5'),
        row(T, 'Sell', 'USDT', '-1000'),
      ),
    );
    expect(out.issues).toEqual([]);
    expect(out.events).toHaveLength(2);
    expect(ev(out, 'BUY').quantity).toBe('1.5');
    expect(ev(out, 'SELL').quantity).toBe('3000');
  });

  it('same coin in and out stops', () => {
    const out = read(csv(row(T, 'Buy', 'ETH', '1'), row(T, 'Sell', 'ETH', '-1')));
    expect(codes(out)).toEqual(['crypto-same-coin-trade']);
    expect(out.issues[0]?.params).toEqual({ coin: 'ETH' });
  });

  it('a fee-only group is ambiguous', () => {
    const out = read(csv(row(T, 'Transaction Fee', 'BNB', '-0.01')));
    expect(codes(out)).toEqual(['binance-trade-ambiguous']);
  });

  it('dust conversion pairs coins with BNB rows and shares one tradeId', () => {
    const out = read(
      csv(
        row(T, 'Small Assets Exchange BNB', 'DOGE', '-100'),
        row(T, 'Small Assets Exchange BNB', 'XRP', '-20'),
        row(T, 'Small Assets Exchange BNB', 'BNB', '0.002'),
        row(T, 'Small Assets Exchange BNB', 'BNB', '0.003'),
      ),
    );
    expect(out.issues).toEqual([]);
    expect(out.events).toHaveLength(4);
    const sells = out.events.filter((e) => e.type === 'SELL');
    const buys = out.events.filter((e) => e.type === 'BUY');
    expect(sells.map((e) => e.quantity)).toEqual(['100', '20']);
    expect(buys.map((e) => e.quantity)).toEqual(['0.002', '0.003']);
    expect(new Set(out.events.map((e) => e.tradeId)).size).toBe(1);
    expect(new Set(out.events.map((e) => e.id)).size).toBe(4);
  });

  it('dust with a different number of BNB rows is ambiguous', () => {
    const out = read(
      csv(
        row(T, 'Small assets exchange BNB', 'DOGE', '-100'),
        row(T, 'Small assets exchange BNB', 'XRP', '-20'),
        row(T, 'Small assets exchange BNB', 'BNB', '0.005'),
      ),
    );
    expect(codes(out)).toEqual(['binance-trade-ambiguous']);
  });
});

describe('Binance other operations', () => {
  it('an unknown operation stops and names it', () => {
    const out = read(csv(row(T, 'Quantum Magic', 'BTC', '1')));
    expect(out.issues[0]).toMatchObject({ code: 'binance-operation-not-supported', source: { row: 2 } });
    expect(out.issues[0]?.params).toEqual({ operation: 'Quantum Magic' });
  });

  it('a margin or futures account stops', () => {
    const out = read(csv(row(T, 'Buy', 'BTC', '1', 'Isolated Margin')));
    expect(codes(out)).toEqual(['binance-operation-not-supported']);
  });

  it('out-of-scope operations stop', () => {
    const out = read(csv(row(T, 'P2P Trading', 'USDT', '10'), row(T, 'Buy Crypto With Card', 'BTC', '1')));
    expect(codes(out)).toEqual(['binance-operation-not-supported', 'binance-operation-not-supported']);
  });

  it('deposit, withdraw, fiat moves', () => {
    const out = read(
      csv(
        row(T, 'Deposit', 'BTC', '0.5'),
        row(T, 'Withdraw', 'ETH', '-2'),
        row(T, 'Fiat Deposit', 'EUR', '100'),
        row(T, 'Deposit', 'EUR', '100'),
        row(T, 'Fiat Withdraw', 'EUR', '-100'),
      ),
    );
    expect(out.issues).toEqual([]);
    expect(out.events.map((e) => [e.type, e.quantity])).toEqual([
      ['TRANSFER_IN', '0.5'],
      ['TRANSFER_OUT', '2'],
    ]);
  });

  it('rewards become REWARD events; a negative reward stops', () => {
    const out = read(csv(row(T, 'Simple Earn Flexible Interest', 'USDT', '0.01')));
    expect(out.events).toHaveLength(1);
    expect(out.events[0]).toMatchObject({ type: 'REWARD', quantity: '0.01', id: 'binance:h1.csv:2' });
    const bad = read(csv(row(T, 'Staking Rewards', 'ETH', '-1')));
    expect(codes(bad)).toEqual(['invalid-value']);
  });

  it('balanced internal moves give no events; unbalanced ones stop', () => {
    const ok = read(
      csv(row(T, 'Simple Earn Flexible Subscription', 'USDT', '-100'), row(T, 'transfer_in', 'USDT', '100')),
    );
    expect(ok.events).toEqual([]);
    expect(ok.issues).toEqual([]);
    const bad = read(csv(row(T, 'Staking Purchase', 'ETH', '-3')));
    expect(codes(bad)).toEqual(['binance-transfer-unbalanced']);
    expect(bad.issues[0]?.params).toEqual({ coin: 'ETH', time: T });
  });

  it('reads scientific notation exactly', () => {
    const out = read(csv(row(T, 'Deposit', 'BTC', '1E-8'), row(T, 'Withdraw', 'BTC', '-2.5e-7')));
    expect(out.events.map((e) => e.quantity)).toEqual(['0.00000001', '0.00000025']);
  });

  it('an invalid value is reported with its row', () => {
    const out = read(csv(row('not a time', 'Deposit', 'BTC', '1'), row(T, 'Deposit', 'BTC', 'abc')));
    expect(out.issues.map((i) => [i.code, i.source?.row])).toEqual([
      ['invalid-value', 2],
      ['invalid-value', 3],
    ]);
  });

  it('accepts two-digit years', () => {
    const out = read(csv(row('26-03-05 10:00:00', 'Deposit', 'BTC', '1')));
    expect(out.events[0]?.time).toBe('2026-03-05T10:00:00Z');
  });
});

describe('Binance overlapping files', () => {
  const a = row(T, 'Deposit', 'BTC', '0.5');
  const b = row('2026-03-06 10:00:00', 'Deposit', 'BTC', '0.7');
  it('the same row in two files counts once, with a warning', () => {
    const out = read(csv(a), csv(a, b));
    expect(out.events).toHaveLength(2);
    expect(out.issues).toHaveLength(1);
    expect(out.issues[0]).toMatchObject({ severity: 'warning', code: 'binance-duplicate-rows' });
    expect(out.issues[0]?.params).toEqual({ count: '1' });
  });
  it('two identical rows in one file count twice, without a warning', () => {
    const out = read(csv(a, a));
    expect(out.events).toHaveLength(2);
    expect(out.issues).toEqual([]);
  });
  it('different User_IDs are separate accounts', () => {
    const other = row(T, 'Deposit', 'BTC', '0.5', 'Spot', '22222');
    const out = read(csv(a), csv(other));
    expect(out.events).toHaveLength(2);
    expect(out.issues).toEqual([]);
  });
});
