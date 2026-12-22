import { describe, expect, it } from 'vitest';
import { sofiaDate } from '../../core/dates';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { DetectedFile, ReaderOutput } from '../types';
import { ibkr } from './index';
import { parseActivityStatement, parsePeriod } from './sections';
import { parseCsv } from '../shared/csv';
import activity2025 from './fixtures/activity-2025.csv?raw';
import activity2026 from './fixtures/activity-2026.csv?raw';

function detected(name: string, text: string): DetectedFile {
  const bytes = new TextEncoder().encode(text);
  const kind = ibkr.detect({ name, bytes, text });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text, brokerId: 'ibkr', kind };
}

function read(files: [string, string][], taxYear = 2026, startDate?: string): ReaderOutput {
  const ctx = startDate === undefined ? { taxYear } : { taxYear, startDate };
  return ibkr.read(
    files.map(([name, text]) => detected(name, text)),
    ctx,
  );
}

const both: [string, string][] = [
  ['a25.csv', activity2025],
  ['a26.csv', activity2026],
];
const blocking = (out: ReaderOutput): Issue[] => out.issues.filter((i) => i.severity === 'blocking');
const codes = (out: ReaderOutput): string[] => blocking(out).map((i) => i.code);

function eventOf(out: ReaderOutput, id: string): BrokerEvent {
  const found = out.events.find((e) => e.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
}

/** The 2026 fixture with every line that contains `find` replaced (or removed when `replacement` is null). */
function edit2026(find: string, replacement: string | null): string {
  return activity2026
    .split('\n')
    .flatMap((line) => (line.includes(find) ? (replacement === null ? [] : [replacement]) : [line]))
    .join('\n');
}

describe('IBKR reader, a split given as two rows', () => {
  const row = (line: string, quantity: string): string => line.replace('",15,0,0,0,', `",${quantity},0,0,0,`);
  const splitLine = activity2026
    .split('\n')
    .find((line) => line.startsWith('Corporate Actions,Data')) as string;
  const splitsOf = (...quantities: string[]) => {
    const text = edit2026('Corporate Actions,Data', quantities.map((q) => row(splitLine, q)).join('\n'));
    return read([
      ['a25.csv', activity2025],
      ['a26.csv', text],
    ]);
  };

  it('is one split when one row takes the old shares out and the other puts the new ones in', () => {
    const out = splitsOf('-5', '20');
    expect(blocking(out)).toEqual([]); // the Open Positions still agree
    expect(out.events.filter((e) => e.type === 'SPLIT').map((e) => [e.source.row, e.splitRatio])).toEqual([
      [18, { from: '1', to: '4' }],
    ]);
  });

  it('keeps both rows when their quantities have the same sign', () => {
    const out = splitsOf('5', '20');
    expect(out.events.filter((e) => e.type === 'SPLIT')).toHaveLength(2);
    expect(codes(out)).toEqual(['ibkr-positions-mismatch']);
  });
});

describe('IBKR detection and section parser', () => {
  it('recognises an Activity Statement and nothing else', () => {
    expect(detected('a.csv', activity2026).kind).toBe('activity-statement');
    const text = 'name,age\nAnna,3\n';
    expect(ibkr.detect({ name: 'x.csv', bytes: new Uint8Array(), text })).toBeNull();
    expect(ibkr.detect({ name: 'x.csv', bytes: new Uint8Array(), text: null })).toBeNull();
    const flex = 'ClientAccountID,Symbol\nU1,ACME\n';
    expect(ibkr.detect({ name: 'x.csv', bytes: new Uint8Array(), text: flex })).toBeNull();
  });

  it('uses the latest Header of a section for each Data row and skips sums', () => {
    const parsed = parseActivityStatement(parseCsv(activity2025), 'a.csv', new Set());
    const trades = parsed.sections.get('Trades') ?? [];
    expect(
      trades.map((r) => [r.line, r.cells['Asset Category'], r.cells['Comm/Fee'] ?? r.cells['Comm in USD']]),
    ).toEqual([
      [14, 'Stocks', '-1'],
      [15, 'Stocks', '-1'],
      [16, 'Stocks', '-2'],
      [20, 'Forex', '-2'],
    ]);
    expect(parsed.sections.get('Dividends')?.length).toBe(1); // the Total row is left out
    expect(parsed.issues).toEqual([]);
  });

  it('parses the period', () => {
    expect(parsePeriod('January 1, 2026 - December 31, 2026')).toEqual({
      start: '2026-01-01',
      end: '2026-12-31',
    });
    expect(parsePeriod('Jan 1, 2026 - Dec 31, 2026')).toBeNull();
    expect(parsePeriod('February 30, 2026 - March 31, 2026')).toBeNull();
    expect(parsePeriod('December 31, 2026 - January 1, 2026')).toBeNull();
  });
});

describe('IBKR reader, two consecutive annual statements', () => {
  const out = read(both);

  it('reads without blocking issues, and the positions agree with the trades', () => {
    expect(blocking(out)).toEqual([]);
    expect(out.issues).toEqual([]);
  });

  it('turns the rows into events with true line numbers', () => {
    expect(out.events.map((e) => [e.id, e.type, e.instrument?.symbol])).toEqual([
      ['ibkr:a25.csv:14', 'BUY', 'ACME'],
      ['ibkr:a25.csv:16', 'BUY', 'BETA'],
      ['ibkr:a25.csv:20', 'CASH', undefined],
      ['ibkr:a25.csv:32', 'INTEREST', 'INTERACTIVE BROKERS'],
      ['ibkr:a25.csv:11', 'CASH', undefined],
      ['ibkr:a26.csv:10', 'SELL', 'ACME'],
      ['ibkr:a26.csv:12', 'SELL', 'BETA'],
      ['ibkr:a26.csv:13', 'BUY', 'GAMMA'],
      ['ibkr:a26.csv:14', 'BUY', 'ACME'],
      ['ibkr:a26.csv:24', 'DIVIDEND', 'ACME'],
      ['ibkr:a26.csv:27', 'DIVIDEND', 'BETA'],
      ['ibkr:a26.csv:17', 'SPLIT', 'GAMMA'],
      ['ibkr:a26.csv:35', 'FEE', undefined],
      ['ibkr:a26.csv:36', 'INTEREST', 'INTERACTIVE BROKERS'],
      ['ibkr:a26.csv:37', 'INTEREST', 'INTERACTIVE BROKERS'],
      ['ibkr:a26.csv:7', 'FEE', undefined],
    ]);
  });

  it('counts Order rows only, not the repeated Trade row, and skips ClosedLot rows', () => {
    expect(out.events.filter((e) => e.type === 'BUY' && e.instrument?.symbol === 'ACME').length).toBe(2);
    expect(out.rowCounts['a25.csv']).toBe(22);
  });

  it('reads a sale: absolute quantity and proceeds, fee, US Eastern time as an instant', () => {
    const sell = eventOf(out, 'ibkr:a26.csv:10');
    expect(sell.quantity).toBe('4');
    expect(sell.gross).toEqual({ amount: '480', currency: 'USD' });
    expect(sell.fees).toEqual({ amount: '1.5', currency: 'USD' });
    expect(sell.time).toBe('2026-02-10T15:00:00-05:00');
    expect(sell.price).toBeUndefined();
  });

  it('takes the Sofia date across midnight (18:30 in New York in June is 01:30 the next day in Sofia)', () => {
    const buy = eventOf(out, 'ibkr:a26.csv:14');
    expect(buy.time).toBe('2026-06-10T18:30:00-04:00');
    expect(sofiaDate(buy.time)).toBe('2026-06-11');
  });

  it('reads thousands separators and fractional-share codes', () => {
    expect(eventOf(out, 'ibkr:a25.csv:16').quantity).toBe('1000');
    expect(eventOf(out, 'ibkr:a26.csv:13').type).toBe('BUY');
  });

  it('adds ISIN, name and kind from Financial Instrument Information', () => {
    expect(eventOf(out, 'ibkr:a26.csv:12').instrument).toEqual({
      symbol: 'BETA',
      isin: 'IE0000000002',
      name: 'BETA ETF',
      kind: 'etf',
    });
    expect(eventOf(out, 'ibkr:a26.csv:10').instrument?.kind).toBe('share');
    expect(out.instruments.map((i) => i.symbol).sort()).toEqual([
      'ACME',
      'BETA',
      'GAMMA',
      'INTERACTIVE BROKERS',
    ]);
  });

  it('nets a dividend reversal and repost, and the same for the tax', () => {
    const d = eventOf(out, 'ibkr:a26.csv:24');
    expect(d.time).toBe('2026-03-15');
    expect(d.gross).toEqual({ amount: '3.6', currency: 'USD' });
    expect(d.taxWithheld).toEqual({ amount: '0.54', currency: 'USD' });
    expect(d.instrument).toMatchObject({ symbol: 'ACME', isin: 'US0000000001' });
    const etf = eventOf(out, 'ibkr:a26.csv:27');
    expect(etf.gross).toEqual({ amount: '10', currency: 'USD' });
    expect(etf.taxWithheld).toEqual({ amount: '0', currency: 'USD' });
  });

  it('leaves out dividends of other years', () => {
    expect(read([['a25.csv', activity2025]], 2025).events.filter((e) => e.type === 'DIVIDEND').length).toBe(
      1,
    );
    expect(out.events.filter((e) => e.type === 'DIVIDEND' && e.time.startsWith('2025')).length).toBe(0);
  });

  it('reads a split as a ratio (4 for 1: one old share becomes four)', () => {
    expect(eventOf(out, 'ibkr:a26.csv:17').splitRatio).toEqual({ from: '1', to: '4' });
  });

  it('reads interest and fees: credit interest is INTEREST, charges are FEE', () => {
    const early = eventOf(out, 'ibkr:a25.csv:32');
    expect(early.gross).toEqual({ amount: '0.5', currency: 'USD' });
    expect(early.interestKind).toBe('broker-cash');
    expect(early.taxWithheld).toBeUndefined();
    expect(early.instrument).toEqual({
      symbol: 'INTERACTIVE BROKERS',
      name: 'Interactive Brokers',
      kind: 'other',
    });
    expect(eventOf(out, 'ibkr:a26.csv:35').fees).toEqual({ amount: '1.2', currency: 'USD' });
    expect(eventOf(out, 'ibkr:a26.csv:7').fees).toEqual({ amount: '4.5', currency: 'USD' });
  });
});

describe('IBKR reader, trades', () => {
  it('uses Trade rows when the section has no Order row', () => {
    const text = activity2025
      .replace('Trades,Data,Order,Stocks,USD,ACME', 'Trades,Data,Trade,Stocks,USD,ACME')
      .replace('Trades,Data,Order,Stocks,USD,BETA', 'Trades,Data,Trade,Stocks,USD,BETA')
      .replace('Trades,Data,Order,Forex', 'Trades,Data,Trade,Forex');
    const out = read([['a.csv', text]], 2025);
    expect(out.events.filter((e) => e.type === 'BUY').length).toBe(3);
  });

  it('stops on an options row', () => {
    const text = edit2026('GAMMA","', null).replace(
      'Trades,Data,Order,Stocks,USD,GAMMA',
      'Trades,Data,Order,Equity and Index Options,USD,GAMMA',
    );
    const out = read([['a26.csv', text]]);
    expect(
      blocking(out).map((i) => [i.code, i.source?.file, i.source?.row, i.params['category']]),
    ).toContainEqual(['ibkr-asset-not-supported', 'a26.csv', 13, 'Equity and Index Options']);
  });

  it('stops on a trade code it does not accept, naming the code', () => {
    const text = activity2026.replace('-400,78.5,0,C', '-400,78.5,0,C;A;Ex');
    const out = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(out).map((i) => [i.code, i.source?.row, i.params['code']])).toEqual([
      ['ibkr-trade-code', 10, 'A'],
      ['ibkr-trade-code', 10, 'Ex'],
    ]);
  });

  it('refuses invalid quantity, proceeds, fee and time with the row', () => {
    for (const [from, to, column] of [
      ['-4,120,119,480,-1.5', '0,120,119,480,-1.5', 'Quantity'],
      ['-4,120,119,480,-1.5', '-4,120,119,0,-1.5', 'Proceeds'],
      ['-4,120,119,480,-1.5', '-4,120,119,480,x', 'Comm/Fee'],
      ['2026-02-10, 15:00:00', '10 Feb 2026', 'Date/Time'],
      ['2026-03-08, 15:00:00', '2026-03-08, 02:30:00', 'Date/Time'],
    ] as const) {
      const text = activity2026
        .replace(from, to)
        .replace(
          '2026-02-10, 15:00:00',
          from.startsWith('2026-03') ? '2026-03-08, 02:30:00' : '2026-02-10, 15:00:00',
        );
      const out = read([['a26.csv', text]]);
      expect(
        blocking(out).some((i) => i.code === 'invalid-value' && i.params['column'] === column),
        column,
      ).toBe(true);
    }
  });

  it('names a missing column of the Stocks header', () => {
    const text = activity2026.replace(',Comm/Fee,', ',Fee,');
    const out = read([['a26.csv', text]]);
    expect(blocking(out).map((i) => [i.code, i.source?.row, i.params['missing']])).toContainEqual([
      'header-mismatch',
      9,
      'Comm/Fee',
    ]);
  });
});

describe('IBKR reader, interest', () => {
  const out = read(both);

  it('reads credit interest with the tax withheld on it, and lending income without', () => {
    expect(blocking(out)).toEqual([]);
    const credit = eventOf(out, 'ibkr:a26.csv:36');
    expect(credit.type).toBe('INTEREST');
    expect(credit.time).toBe('2026-03-31');
    expect(credit.gross).toEqual({ amount: '0.5', currency: 'USD' });
    expect(credit.taxWithheld).toEqual({ amount: '0.1', currency: 'USD' });
    expect(credit.interestKind).toBe('broker-cash');
    const lending = eventOf(out, 'ibkr:a26.csv:37');
    expect(lending.gross).toEqual({ amount: '0.25', currency: 'USD' });
    expect(lending.taxWithheld).toBeUndefined();
    expect(lending.interestKind).toBe('securities-lending');
  });

  it('does not treat the interest withholding as a dividend tax', () => {
    const dividends = out.events.filter((e) => e.type === 'DIVIDEND');
    expect(dividends.map((e) => e.taxWithheld?.amount)).toEqual(['0.54', '0']);
  });

  it('sums several credit rows and their tax of one currency and date into one event', () => {
    const text = activity2026
      .replace(
        'Interest,Data,USD,2026-03-31,USD Credit Interest for Mar-2026,0.5',
        'Interest,Data,USD,2026-03-31,USD Credit Interest for Mar-2026,0.5\nInterest,Data,USD,2026-03-31,USD Credit Interest for Mar-2026,0.3',
      )
      .replace(
        'Withholding Tax,Data,USD,2026-03-31,Withholding @ 20% on Credit Interest for Mar-2026,-0.1,',
        'Withholding Tax,Data,USD,2026-03-31,Withholding @ 20% on Credit Interest for Mar-2026,-0.1,\nWithholding Tax,Data,USD,2026-03-31,Withholding @ 20% on Credit Interest for Mar-2026,-0.06,',
      );
    const o = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(o)).toEqual([]);
    const credit = o.events.filter((e) => e.type === 'INTEREST' && e.time === '2026-03-31');
    expect(credit.map((e) => [e.id, e.gross, e.taxWithheld])).toEqual([
      [
        'ibkr:a26.csv:37', // one more withholding row above shifts the interest rows by one
        { amount: '0.8', currency: 'USD' },
        { amount: '0.16', currency: 'USD' },
      ],
    ]);
  });

  it('stops on interest tax without interest of the same currency and date', () => {
    const text = edit2026('Credit Interest for Mar-2026,0.5', null);
    const o = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(o).map((i) => [i.code, i.source?.row, i.params])).toEqual([
      ['ibkr-interest-tax-unmatched', 33, { date: '2026-03-31', currency: 'USD', amount: '-0.1' }],
    ]);
  });

  it('stops on interest tax that sums positive', () => {
    const text = activity2026.replace('Mar-2026,-0.1,', 'Mar-2026,0.1,');
    const o = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(o).map((i) => [i.code, i.source?.row, i.params['column'], i.params['value']])).toEqual([
      ['invalid-value', 33, 'Amount', '0.1'],
    ]);
  });

  it('stops on negative credit or lending interest, and gives no event for exactly zero', () => {
    const negative = edit2026(
      'Credit Interest for Mar-2026,0.5',
      'Interest,Data,USD,2026-03-31,USD Credit Interest for Mar-2026,-0.5',
    );
    expect(
      blocking(read(both.slice(0, 1).concat([['a26.csv', negative]]))).map((i) => [
        i.code,
        i.params['column'],
      ]),
    ).toContainEqual(['invalid-value', 'Amount']);
    const zero = edit2026(
      '(SYEP)',
      'Interest,Data,USD,2026-04-30,USD IBKR Managed Securities (SYEP) Interest for Apr-2026,0',
    );
    const o = read(both.slice(0, 1).concat([['a26.csv', zero]]));
    expect(blocking(o)).toEqual([]);
    expect(o.events.filter((e) => e.type === 'INTEREST' && e.time === '2026-04-30')).toEqual([]);
  });

  it('keeps interest of other years as events (the engine ignores them)', () => {
    const o = read([['a25.csv', activity2025]], 2025);
    expect(o.events.filter((e) => e.type === 'INTEREST').map((e) => e.time)).toEqual(['2025-12-31']);
  });
});

describe('IBKR reader, dividends and withholding tax', () => {
  it('stops on a payment in lieu, a return of capital and anything not a cash dividend', () => {
    for (const rest of [
      'Payment in Lieu of Dividend (Ordinary Dividend)',
      'Cash Dividend USD 0.60 per Share (Return of Capital)',
      'Stock Dividend 1 for 10',
    ]) {
      const text = edit2026('2026-04-20,BETA', `Dividends,Data,USD,2026-04-20,BETA(IE0000000002) ${rest},10`);
      const out = read([
        ['a25.csv', activity2025],
        ['a26.csv', text],
      ]);
      expect(codes(out), rest).toEqual(['ibkr-dividend-not-supported']);
    }
  });

  it('stops on a description it cannot parse', () => {
    const text = edit2026('2026-04-20,BETA', 'Dividends,Data,USD,2026-04-20,Some text,10');
    const out = read([['a26.csv', text]]);
    expect(blocking(out).map((i) => [i.code, i.params['column']])).toContainEqual([
      'invalid-value',
      'Description',
    ]);
  });

  it('stops on a dividend group that adds up below zero', () => {
    const text = edit2026(
      '2026-04-20,BETA',
      'Dividends,Data,USD,2026-04-20,BETA(IE0000000002) Cash Dividend USD 0.02 per Share (Ordinary Dividend),-10',
    );
    expect(codes(read(both.slice(0, 1).concat([['a26.csv', text]])))).toEqual(['ibkr-dividend-negative']);
  });

  it('gives no event for a group that adds up to zero', () => {
    const text = edit2026(
      '2026-04-20,BETA',
      'Dividends,Data,USD,2026-04-20,BETA(IE0000000002) Cash Dividend USD 0.02 per Share (Ordinary Dividend),0',
    );
    const out = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(out)).toEqual([]);
    expect(out.events.filter((e) => e.type === 'DIVIDEND').length).toBe(1);
  });

  it('reads a withholding section without the Code column', () => {
    const lines = activity2026
      .split('\n')
      .map((line) => (line.startsWith('Withholding Tax,') ? line.split(',').slice(0, -1).join(',') : line));
    const out = read(both.slice(0, 1).concat([['a26.csv', lines.join('\n')]]));
    const reference = read(both);
    expect(blocking(out)).toEqual([]);
    const taxes = (o: typeof out) => o.events.filter((e) => e.type === 'DIVIDEND').map((e) => e.taxWithheld);
    expect(taxes(out)).toEqual(taxes(reference));
  });

  it('stops on tax without a dividend of the same date', () => {
    const text = activity2026.replace(
      'Withholding Tax,Header,Currency,Date,Description,Amount,Code',
      'Withholding Tax,Header,Currency,Date,Description,Amount,Code\nWithholding Tax,Data,USD,2026-04-21,BETA(IE0000000002) Cash Dividend USD 0.02 per Share - IE Tax,-1.5,',
    );
    const out = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(out).map((i) => [i.code, i.params])).toEqual([
      ['ibkr-tax-unmatched', { symbol: 'BETA', date: '2026-04-21', amount: '-1.5' }],
    ]);
  });

  it('stops on tax that does not net out against a zero dividend, and on net positive tax', () => {
    const zero = activity2026
      .replace(
        '2026-04-20,BETA(IE0000000002) Cash Dividend USD 0.02 per Share (Ordinary Dividend),10',
        '2026-04-20,BETA(IE0000000002) Cash Dividend USD 0.02 per Share (Ordinary Dividend),0',
      )
      .replace(
        'Withholding Tax,Header,Currency,Date,Description,Amount,Code',
        'Withholding Tax,Header,Currency,Date,Description,Amount,Code\nWithholding Tax,Data,USD,2026-04-20,BETA(IE0000000002) Cash Dividend USD 0.02 per Share - IE Tax,-1.5,',
      );
    expect(codes(read(both.slice(0, 1).concat([['a26.csv', zero]])))).toEqual(['ibkr-tax-unmatched']);
    const positive = activity2026.replace(
      'Withholding Tax,Data,USD,2026-03-15,ACME(US0000000001) Cash Dividend USD 0.60 per Share - US Tax,-0.54,',
      'Withholding Tax,Data,USD,2026-03-15,ACME(US0000000001) Cash Dividend USD 0.60 per Share - US Tax,0.54,',
    );
    expect(blocking(read(both.slice(0, 1).concat([['a26.csv', positive]]))).map((i) => i.code)).toContain(
      'invalid-value',
    );
  });

  it('skips tax rows of other years together with their dividends', () => {
    const out = read([['a25.csv', activity2025]], 2026);
    expect(out.events.filter((e) => e.type === 'DIVIDEND')).toEqual([]);
    expect(codes(out).filter((c) => c === 'ibkr-tax-unmatched')).toEqual([]);
  });
});

describe('IBKR reader, corporate actions and sections', () => {
  it('stops on a corporate action that is not a split', () => {
    const text = activity2026.replace(
      'GAMMA(US0000000003) Split 4 for 1 (GAMMA, GAMMA INC, US0000000003)',
      'GAMMA(US0000000003) Merged(Acquisition) with DELTA(US0000000004) 1 for 2 (GAMMA, GAMMA INC, US0000000003)',
    );
    const out = read([['a26.csv', text]]);
    expect(blocking(out).map((i) => [i.code, i.source?.row])).toContainEqual(['ibkr-corporate-action', 17]);
  });

  it('stops once per section on a section it does not read', () => {
    const text =
      activity2026 +
      'Transfers,Header,Asset Category,Currency,Symbol,Date,Type,Quantity\nTransfers,Data,Stocks,USD,ACME,2026-05-05,In,1\nTransfers,Data,Stocks,USD,BETA,2026-05-05,In,1\n';
    const out = read([['a26.csv', text]]);
    expect(
      blocking(out)
        .filter((i) => i.code === 'ibkr-section-not-supported')
        .map((i) => [i.source?.row, i.params['section']]),
    ).toEqual([[43, 'Transfers']]);
  });

  it('ignores the informational sections even when they have odd rows', () => {
    const text = activity2026 + 'Cash Report,Header,A,B\nCash Report,Data,1\nNet Asset Value,Bogus,1\n';
    expect(codes(read(both.slice(0, 1).concat([['a26.csv', text]])))).toEqual([]);
  });

  it('stops on a Data row before any Header, and on a row with the wrong number of cells', () => {
    const text =
      activity2026 + 'Mystery,Data,1\n'.replace('Mystery', 'Trades') + 'Dividends,Data,USD,2026-03-15,x\n';
    const out = read([['a26.csv', text]]);
    expect(
      blocking(out).filter((i) => i.code === 'invalid-value' && i.params['column'] === 'row').length,
    ).toBe(2);
  });

  it('stops on a statement without a readable period', () => {
    const text = activity2026.replace('"January 1, 2026 - December 31, 2026"', 'sometime');
    expect(
      blocking(read([['a26.csv', text]])).map((i) => [i.code, i.params['column'], i.source?.row]),
    ).toContainEqual(['invalid-value', 'Period', 3]);
  });
});

describe('IBKR reader, several statements', () => {
  it('stops on overlapping periods', () => {
    const text = activity2026.replace('January 1, 2026', 'December 15, 2025');
    const out = read([
      ['a25.csv', activity2025],
      ['a26.csv', text],
    ]);
    expect(
      blocking(out)
        .filter((i) => i.code === 'ibkr-overlapping-statements')
        .map((i) => i.params),
    ).toEqual([{ first: 'a25.csv', second: 'a26.csv' }]);
  });

  it('stops on a gap of a day or more, naming the missing days', () => {
    const text = activity2026.replace('January 1, 2026', 'January 3, 2026');
    const out = read([
      ['a25.csv', activity2025],
      ['a26.csv', text],
    ]);
    expect(
      blocking(out)
        .filter((i) => i.code === 'ibkr-statement-gap')
        .map((i) => i.params),
    ).toEqual([{ from: '2026-01-01', to: '2026-01-02' }]);
  });

  it('accepts the statements in any upload order', () => {
    const out = read([...both].reverse());
    expect(blocking(out)).toEqual([]);
  });

  it('warns when the last statement ends before the tax year does', () => {
    const text = activity2026.replace('December 31, 2026', 'June 30, 2026');
    const out = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(out.issues.filter((i) => i.code === 'ibkr-statement-ends-early')).toEqual([
      {
        severity: 'warning',
        code: 'ibkr-statement-ends-early',
        source: { broker: 'ibkr', file: 'a26.csv', row: 0 },
        params: { date: '2026-06-30' },
      },
    ]);
  });

  it('stops when the open positions of the last statement differ from the trades (earlier statement missing)', () => {
    const out = read([['a26.csv', activity2026]]);
    expect(blocking(out).map((i) => [i.code, i.source?.row, i.params])).toEqual([
      ['ibkr-positions-mismatch', 19, { symbol: 'ACME', expected: '-2', statement: 'a26.csv' }],
      ['ibkr-positions-mismatch', 20, { symbol: 'BETA', expected: '-500', statement: 'a26.csv' }],
    ]);
  });

  it('stops on a mismatch in the other direction too (shares the trades do not explain)', () => {
    const text = activity2026.replace(
      'Open Positions,Data,Summary,Stocks,USD,GAMMA,20,',
      'Open Positions,Data,Summary,Stocks,USD,GAMMA,21,',
    );
    const out = read(both.slice(0, 1).concat([['a26.csv', text]]));
    expect(blocking(out).map((i) => [i.code, i.params])).toEqual([
      ['ibkr-positions-mismatch', { symbol: 'GAMMA', expected: '20', statement: 'a26.csv' }],
    ]);
    const extra = activity2026.replace(
      'Open Positions,Total',
      'Open Positions,Data,Summary,Stocks,USD,DELTA,3,1,1,1,1,1,1,\nOpen Positions,Total',
    );
    const out2 = read(both.slice(0, 1).concat([['a26.csv', extra]]));
    expect(blocking(out2).map((i) => [i.params['symbol'], i.params['expected']])).toEqual([['DELTA', '0']]);
  });

  it('reports nothing about positions while another blocking issue is open', () => {
    const out = read([
      ['a26.csv', activity2026.replace('C;A;Ex', 'x').replace('-400,78.5,0,C', '-400,78.5,0,A')],
    ]);
    expect(codes(out)).toEqual(['ibkr-trade-code']);
  });
});

describe('IBKR reader, history start date', () => {
  it('leaves out earlier events with a notice and compares only fully seen symbols', () => {
    const out = read(both, 2026, '2026-01-01');
    expect(out.issues.filter((i) => i.code === 'history-start-applied')).toEqual([
      {
        severity: 'warning',
        code: 'history-start-applied',
        source: { broker: 'ibkr', file: '', row: 0 },
        params: { broker: 'Interactive Brokers', date: '2026-01-01', count: '5' },
      },
    ]);
    expect(blocking(out)).toEqual([]);
    expect(out.events.every((e) => e.time >= '2026-01-01')).toBe(true);
    expect(ibkr.supportsStartDate).toBe(true);
  });
});
