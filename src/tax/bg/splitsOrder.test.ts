import { describe, expect, it } from 'vitest';
import type { BrokerEvent, EventType, Instrument } from '../../core/events';
import { calculate } from './calculate';
import { testRateTable } from './testRates';

const X: Instrument = { symbol: 'XXX', isin: 'US0000000001', country: 'US' };
const eur = (amount: string) => ({ amount, currency: 'EUR' });
let row = 0;

function ev(broker: string, type: EventType, time: string, rest: Partial<BrokerEvent> = {}): BrokerEvent {
  row += 1;
  const id = `${broker}:${row}`;
  return { id, source: { broker, file: `${broker}.csv`, row }, type, time, instrument: X, ...rest };
}

const buy = (broker: string, time: string, quantity: string, cost: string) =>
  ev(broker, 'BUY', time, { quantity, gross: eur(cost) });
const sell = (broker: string, time: string, quantity: string) =>
  ev(broker, 'SELL', time, { quantity, gross: eur('1000') });
const counted = (broker: string, time: string, quantityBefore: string, quantityAfter: string) =>
  ev(broker, 'SPLIT', time, { quantityBefore, quantityAfter });
const ratio = (broker: string, time: string, from: string, to: string) =>
  ev(broker, 'SPLIT', time, { splitRatio: { from, to } });

const run = (events: BrokerEvent[]) => calculate({ events, taxYear: 2026, rates: testRateTable() });

function ok(events: BrokerEvent[]) {
  const result = run(events);
  if (result.status !== 'ok') throw new Error(JSON.stringify(result.issues));
  return result;
}

const codes = (events: BrokerEvent[]) => run(events).issues.map((i) => i.code);
const held = (events: BrokerEvent[]) => ok(events).appendix8Part1[0]?.quantity;

describe('a split of a share held at two brokers', () => {
  const both = () => [buy('revolut', '2026-01-05', '10', '100'), buy('trading212', '2026-01-05', '5', '50')];

  it('checks each broker against its own shares and splits everything once', () => {
    const events = [
      ...both(),
      counted('revolut', '2026-02-02', '10', '40'),
      counted('trading212', '2026-02-04', '5', '20'),
    ];
    expect(held(events)).toBe('60');
    expect(codes(events)).toEqual(['split-counted-once']);
  });

  it('splits the other broker too when only one reports it', () => {
    expect(held([...both(), counted('revolut', '2026-02-02', '10', '40')])).toBe('60');
  });

  it('still blocks a count that matches neither', () => {
    expect(codes([...both(), counted('revolut', '2026-02-02', '7', '28')])).toEqual(['split-mismatch']);
  });

  it('checks a later split against each broker after the first one', () => {
    const events = [
      ...both(),
      counted('revolut', '2026-02-02', '10', '40'),
      counted('trading212', '2026-03-02', '20', '40'),
    ];
    expect(held(events)).toBe('120');
  });
});

describe('a split given twice', () => {
  const bought = () => buy('ibkr', '2026-01-05', '15', '150');

  it('applies a broker split and the same manual one once', () => {
    const events = [
      bought(),
      ratio('ibkr', '2026-02-02', '1', '10'),
      ratio('manual', '2026-02-01', '1', '10'),
    ];
    expect(held(events)).toBe('150');
  });

  it('keeps a sale between the two dates after the split of the broker', () => {
    const events = [
      bought(),
      ratio('manual', '2026-02-08', '1', '10'),
      ratio('ibkr', '2026-02-02', '1', '10'),
      sell('ibkr', '2026-02-03', '100'),
    ];
    expect(held(events)).toBe('50');
  });

  it('blocks two different ratios', () => {
    const events = [
      bought(),
      ratio('ibkr', '2026-02-02', '1', '10'),
      ratio('manual', '2026-02-02', '1', '4'),
    ];
    expect(codes(events)).toEqual(['split-conflict']);
  });

  it('applies two splits far apart twice', () => {
    const events = [
      bought(),
      ratio('ibkr', '2026-02-02', '1', '10'),
      ratio('manual', '2026-03-02', '1', '10'),
    ];
    expect(held(events)).toBe('1500');
  });
});

describe('a split with shares entered by hand', () => {
  const mixed = () => [buy('manual', '2026-01-05', '10', '100'), buy('revolut', '2026-01-06', '10', '100')];

  it('takes a broker count that includes them', () => {
    expect(held([...mixed(), counted('trading212', '2026-02-02', '10', '40')])).toBe('80');
    expect(held([...mixed(), counted('revolut', '2026-02-02', '20', '80')])).toBe('80');
  });

  it('does not trust a ratio from the broker shares alone unless a second report confirms it', () => {
    const events = [...mixed(), counted('revolut', '2026-02-02', '10', '70')];
    expect(codes(events)).toEqual(['split-mismatch']);
    const confirmed = [
      ...mixed(),
      counted('revolut', '2026-02-02', '10', '40'),
      ratio('manual', '2026-02-02', '1', '4'),
    ];
    expect(held(confirmed)).toBe('80');
  });
});

describe('the order of trades', () => {
  const costOf = (events: BrokerEvent[]) => ok(events).sales[0]?.cost.eur;

  it('compares moments, not the text of times with different offsets', () => {
    // 09:00+08:00 is 01:00 UTC: before the sale at 02:00 UTC, which is before the purchase at 03:00 UTC.
    const events = [
      buy('kucoin', '2026-01-05T09:00:00+08:00', '1', '100'),
      sell('binance', '2026-01-05T02:00:00Z', '1'),
      buy('binance', '2026-01-05T03:00:00Z', '1', '300'),
    ];
    expect(costOf(events)).toBe('100.00');
  });

  it.each([
    ['a-sales', 'b-buys'],
    ['b-sales', 'a-buys'],
  ])('puts an untimed purchase before a sale of the same day (%s, %s)', (salesFile, buysFile) => {
    const inFile = (e: BrokerEvent, file: string) => ({ ...e, source: { ...e.source, file } });
    const events = [
      buy('etrade', '2026-01-05', '1', '100'),
      inFile(sell('etrade', '2026-02-02', '1'), salesFile),
      inFile(buy('etrade', '2026-02-02', '1', '1000'), buysFile),
    ];
    expect(costOf(events)).toBe('550.00');
    expect(ok(events).openQuestionsUsed.map((q) => q.id)).toContain('same-day-order');
  });

  it('keeps the order of timed trades and raises no open question', () => {
    const events = [
      buy('revolut', '2026-01-05T10:00:00Z', '1', '100'),
      sell('revolut', '2026-02-02T10:00:00Z', '1'),
      buy('revolut', '2026-02-02T11:00:00Z', '1', '1000'),
    ];
    expect(costOf(events)).toBe('100.00');
    expect(ok(events).openQuestionsUsed.map((q) => q.id)).not.toContain('same-day-order');
  });
});
