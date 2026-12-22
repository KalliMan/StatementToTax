import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import type { DetectedFile, ReaderOutput } from '../types';
import { kucoin } from './index';

// All data below is made up.
const SPOT_HEAD = (zone: string): string =>
  `UID,Account Type,Order ID,Order Time(${zone}),Symbol,Side,Order Type,Order Price,Order Amount,Avg. Filled Price,Filled Amount,Filled Volume,Filled Volume (USDT),Filled Time(${zone}),Fee,Fee Currency,Tax,Status`;
const spotRow = (o: {
  id: string;
  symbol: string;
  side: string;
  amount: string;
  volume: string;
  time: string;
  fee: string;
  feeCoin: string;
  status?: string;
}): string =>
  `100,Trade,${o.id},${o.time},${o.symbol},${o.side},limit,1,${o.amount},1,${o.amount},${o.volume},999,${o.time},${o.fee},${o.feeCoin},0,${o.status ?? 'DONE'}`;

function file(name: string, text: string): DetectedFile {
  const bytes = new TextEncoder().encode(text);
  const kind = kucoin.detect({ name, bytes, text });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text, brokerId: 'kucoin', kind };
}
const read = (...files: [string, string][]): ReaderOutput =>
  kucoin.read(
    files.map(([n, t]) => file(n, t)),
    { taxYear: 2026 },
  );
const codes = (o: ReaderOutput): string[] => o.issues.map((i) => i.code);
const ev = (o: ReaderOutput, type: string): BrokerEvent => {
  const e = o.events.find((x) => x.type === type);
  if (!e) throw new Error(`no ${type}`);
  return e;
};

const spot = (zone: string, ...rows: string[]): string => [SPOT_HEAD(zone), ...rows].join('\n');
const buyEth = spotRow({
  id: 'A1',
  symbol: 'ETH-USDT',
  side: 'buy',
  amount: '1',
  volume: '3000',
  time: '2026-03-01 10:00:00',
  fee: '0.001',
  feeCoin: 'ETH',
});

const CONVERT = (zone: string): string =>
  `UID,Account Type,Sell,Buy,Price,Status,Time of Update(${zone})\n100,Trade,1.5 USDT,0.0005 BTC,1,SUCCESS,2026-03-02 12:00:00`;
const DEPOSIT = (zone: string): string =>
  `UID,Account Type,Time(${zone}),Coin,Amount,Fee,Hash,Deposit Address,Transfer Network,Status,Remarks\n100,Funding,2026-03-03 09:00:00,BTC,0.5,0,h1,addr,BTC,SUCCESS,`;
const WITHDRAWAL = (zone: string): string =>
  `UID,Account Type,Time(${zone}),Coin,Amount,Fee,Withdrawal Address/Account,Hash,Status,Remarks\n100,Funding,2026-03-04 09:00:00,BTC,0.5,0.0002,addr,h2,SUCCESS,`;
const EARN = (zone: string): string =>
  `UID,Account Type,Order ID,Time(${zone}),Staked Coin,Product Type,Earnings Coin,Amount\n100,Earn,E1,2026-03-05 00:00:00,ETH,Staking,ETH,0.002`;

describe('KuCoin detection', () => {
  it.each([
    ['UTC+02:00', 'spot-orders', (z: string) => spot(z, buyEth)],
    ['UTC', 'convert-orders', CONVERT],
    ['UTC+02:00', 'deposits', DEPOSIT],
    ['UTC', 'withdrawals', WITHDRAWAL],
    ['UTC-05:00', 'earn-profit', EARN],
  ])('%s → %s', (zone, kind, make) => {
    expect(file('f.csv', make(zone)).kind).toBe(kind);
  });

  it('refuses futures files by name and ignores other files', () => {
    const text = 'UID,Account Type,Symbol,Realized PNL\n1,Futures,X,1';
    const out = read(['fut.csv', text]);
    expect(codes(out)).toEqual(['kucoin-file-not-supported']);
    expect(out.issues[0]?.params).toEqual({ file: 'fut.csv' });
    expect(kucoin.detect({ name: 'x.csv', bytes: new Uint8Array(), text: 'a,b\n1,2' })).toBeNull();
    expect(kucoin.detect({ name: 'x.csv', bytes: new Uint8Array(), text: null })).toBeNull();
  });
});

describe('KuCoin spot orders', () => {
  it('buys ETH with the fee in ETH (net quantity) and applies the file zone', () => {
    const out = read(['s.csv', spot('UTC+02:00', buyEth)]);
    expect(out.issues).toEqual([]);
    const buy = ev(out, 'BUY');
    expect(out.events.map((e) => e.type)).toEqual(['SELL', 'BUY']);
    expect(buy.quantity).toBe('0.999');
    expect(buy.time).toBe('2026-03-01T10:00:00+02:00');
    expect(buy.tradeId).toBe('kucoin:A1');
    expect(buy.id).toBe('kucoin:s.csv:2:buy');
    expect(buy.source).toEqual({ broker: 'kucoin', file: 's.csv', row: 2 });
    expect(ev(out, 'SELL').gross).toEqual({ amount: '3000', currency: 'USDT', asset: 'crypto' });
    expect(out.rowCounts['s.csv']).toBe(1);
  });

  it('keeps a 23:30 UTC sale on 31 Dec as written', () => {
    const row = spotRow({
      id: 'B1',
      symbol: 'BTC-EUR',
      side: 'SELL',
      amount: '0.1',
      volume: '5000',
      time: '2026-12-31 23:30:00',
      fee: '5',
      feeCoin: 'EUR',
    });
    const out = read(['s.csv', spot('UTC', row)]);
    expect(out.events).toHaveLength(1);
    const sell = ev(out, 'SELL');
    expect(sell.time).toBe('2026-12-31T23:30:00Z');
    expect(sell.gross).toEqual({ amount: '5000', currency: 'EUR' });
    expect(sell.fees).toEqual({ amount: '5', currency: 'EUR' });
    expect(sell.tradeId).toBeUndefined();
  });

  it('puts a KCS fee in feeCoin', () => {
    const row = spotRow({
      id: 'C1',
      symbol: 'ETH-USDT',
      side: 'BUY',
      amount: '1',
      volume: '3000',
      time: '2026-03-01 10:00:00',
      fee: '0.2',
      feeCoin: 'KCS',
    });
    const out = read(['s.csv', spot('UTC', row)]);
    expect(ev(out, 'BUY').quantity).toBe('1');
    expect(ev(out, 'SELL').feeCoin).toEqual({
      instrument: { symbol: 'CRYPTO:KCS', name: 'KCS', kind: 'crypto' },
      quantity: '0.2',
    });
  });

  it('plan example: USDT-EUR buy of 2,000 USDT for 1,850 EUR, no fee', () => {
    const row = spotRow({
      id: 'D1',
      symbol: 'USDT-EUR',
      side: 'BUY',
      amount: '2000',
      volume: '1850',
      time: '2026-03-01 10:00:00',
      fee: '0',
      feeCoin: 'EUR',
    });
    const out = read(['s.csv', spot('UTC', row)]);
    expect(out.events).toHaveLength(1);
    expect(ev(out, 'BUY')).toMatchObject({
      quantity: '2000',
      gross: { amount: '1850', currency: 'EUR' },
    });
  });

  it('stops on a symbol without a dash, an unknown status, a missing zone', () => {
    const noDash = spotRow({
      id: 'E1',
      symbol: 'ETHUSDT',
      side: 'BUY',
      amount: '1',
      volume: '1',
      time: '2026-03-01 10:00:00',
      fee: '0',
      feeCoin: 'ETH',
    });
    const out = read(['s.csv', spot('UTC', noDash)]);
    expect(out.issues[0]).toMatchObject({ code: 'invalid-value', params: { column: 'Symbol' } });
    const odd = read(['s.csv', spot('UTC', buyEth.replace('DONE', 'WEIRD'))]);
    expect(odd.issues[0]).toMatchObject({ code: 'kucoin-status', params: { status: 'WEIRD' } });
    const noZone = read(['s.csv', spot('UTC', buyEth).replace('Filled Time(UTC)', 'Filled Time')]);
    expect(noZone.issues[0]).toMatchObject({
      code: 'kucoin-time-zone-missing',
      params: { column: 'Filled Time' },
    });
  });

  it('skips a cancelled order without a fill and reads a cancelled one with a fill', () => {
    const none = spotRow({
      id: 'F1',
      symbol: 'ETH-USDT',
      side: 'BUY',
      amount: '0',
      volume: '0',
      time: '2026-03-01 10:00:00',
      fee: '0',
      feeCoin: 'ETH',
      status: 'CANCELED',
    });
    expect(read(['s.csv', spot('UTC', none)]).events).toEqual([]);
    const part = buyEth.replace('DONE', 'CANCELED');
    expect(read(['s.csv', spot('UTC', part)]).events).toHaveLength(2);
  });

  it('skips the "No matching records found." row', () => {
    const out = read(['s.csv', spot('UTC', buyEth, 'No matching records found.')]);
    expect(out.issues).toEqual([]);
    expect(out.events).toHaveLength(2);
  });

  it('counts the same order in two files once; other content for the same id stops', () => {
    const a = spot('UTC', buyEth);
    expect(read(['a.csv', a], ['b.csv', a]).events).toHaveLength(2);
    const changed = spot('UTC', buyEth.replace(',3000,', ',3100,'));
    const out = read(['a.csv', a], ['b.csv', changed]);
    expect(out.issues).toHaveLength(1);
    expect(out.issues[0]).toMatchObject({ code: 'kucoin-duplicate-conflict', params: { id: 'A1' } });
  });
});

describe('KuCoin other files', () => {
  it('reads a convert row', () => {
    const out = read(['c.csv', CONVERT('UTC+08:00')]);
    expect(out.events.map((e) => e.type)).toEqual(['SELL', 'BUY']);
    expect(ev(out, 'BUY')).toMatchObject({ quantity: '0.0005', time: '2026-03-02T12:00:00+08:00' });
    expect(ev(out, 'SELL').quantity).toBe('1.5');
    expect(ev(out, 'SELL').tradeId).toBe('kucoin-convert:c.csv:2');
    const failed = CONVERT('UTC').replace('SUCCESS', 'FAILED');
    expect(read(['c.csv', failed]).events).toEqual([]);
    expect(read(['c.csv', CONVERT('UTC').replace('SUCCESS', 'PENDING')]).issues[0]?.code).toBe(
      'kucoin-status',
    );
  });

  it('reads a deposit as TRANSFER_IN', () => {
    const e = ev(read(['d.csv', DEPOSIT('UTC')]), 'TRANSFER_IN');
    expect(e).toMatchObject({ quantity: '0.5', instrument: { symbol: 'CRYPTO:BTC' } });
  });

  it('reads a withdrawal as TRANSFER_OUT of amount + fee with networkFee', () => {
    const e = ev(read(['w.csv', WITHDRAWAL('UTC')]), 'TRANSFER_OUT');
    expect(e.quantity).toBe('0.5002');
    expect(e.networkFee).toBe('0.0002');
  });

  it('reads earn profit as REWARD and stops on a processing transfer', () => {
    const e = ev(read(['e.csv', EARN('UTC')]), 'REWARD');
    expect(e).toMatchObject({ quantity: '0.002', instrument: { symbol: 'CRYPTO:ETH' } });
    const out = read(['d.csv', DEPOSIT('UTC').replace('SUCCESS', 'PROCESSING')]);
    expect(out.issues[0]).toMatchObject({ code: 'kucoin-status' });
  });

  it('de-duplicates deposits by hash across files', () => {
    expect(read(['a.csv', DEPOSIT('UTC')], ['b.csv', DEPOSIT('UTC')]).events).toHaveLength(1);
  });

  it('never shows the UID', () => {
    const out = read(['s.csv', spot('UTC', buyEth)]);
    expect(JSON.stringify(out)).not.toContain('"100"');
    expect(out.events.every((e) => !e.id.includes('100'))).toBe(true);
  });
});

describe('KuCoin number style', () => {
  const withAmount = (amount: string): ReaderOutput =>
    read(['w.csv', WITHDRAWAL('UTC').replace(',BTC,0.5,', `,BTC,${amount},`)]);

  it.each(['"0,5"', '"1,234"', '"1,23.4"', '"0,500.5"', '"1.234,5"', '1E-999999'])(
    'stops on %s instead of guessing',
    (amount) => {
      const out = withAmount(amount);
      expect(out.events).toEqual([]);
      expect(out.issues[0]).toMatchObject({
        code: 'invalid-value',
        source: { file: 'w.csv', row: 2 },
        params: { column: 'Amount' },
      });
    },
  );

  it.each([
    ['1E-7', '0.0002001'],
    ['2.5e-3', '0.0027'],
    ['"1,234.50"', '1234.5002'],
  ])('reads %s', (amount, quantity) => {
    const out = withAmount(amount);
    expect(out.issues).toEqual([]);
    expect(ev(out, 'TRANSFER_OUT').quantity).toBe(quantity);
  });
});
