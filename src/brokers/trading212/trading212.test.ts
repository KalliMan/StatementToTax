import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { DetectedFile, ReaderOutput } from '../types';
import { trading212 } from './index';
import history2025 from './fixtures/history-2025.csv?raw';
import history2026 from './fixtures/history-2026.csv?raw';
import oldFormat from './fixtures/old-format.csv?raw';
import splits from './fixtures/splits.csv?raw';
import splitsShifted from './fixtures/splits-shifted.csv?raw';

function detected(name: string, text: string): DetectedFile {
  const bytes = new TextEncoder().encode(text);
  const kind = trading212.detect({ name, bytes, text });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text, brokerId: 'trading212', kind };
}

function read(files: [string, string][], taxYear = 2026, startDate?: string): ReaderOutput {
  const ctx = startDate === undefined ? { taxYear } : { taxYear, startDate };
  return trading212.read(
    files.map(([name, text]) => detected(name, text)),
    ctx,
  );
}

const HEADER =
  'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),Withholding tax,Currency (Withholding tax),ID,Transaction fee,Currency (Transaction fee),Stamp duty,Currency (Stamp duty)';
const withRows = (...rows: string[]): string => [HEADER, ...rows].join('\n') + '\n';
const DEPOSIT = 'Deposit,2026-01-02 09:00:00,,,,,,,100.00,EUR,,,d1,,,,';

function eventOf(out: ReaderOutput, id: string): BrokerEvent {
  const found = out.events.find((e) => e.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
}
const blocking = (out: ReaderOutput): Issue[] => out.issues.filter((i) => i.severity === 'blocking');

describe('Trading 212 detection', () => {
  it('recognises the history export, in both header styles', () => {
    expect(detected('a.csv', history2026).kind).toBe('history');
    expect(detected('b.csv', oldFormat).kind).toBe('history');
  });

  it('does not recognise other text', () => {
    const text = 'name,age\nAnna,3\n';
    expect(trading212.detect({ name: 'x.csv', bytes: new Uint8Array(), text })).toBeNull();
    expect(trading212.detect({ name: 'x.csv', bytes: new Uint8Array(), text: null })).toBeNull();
  });
});

describe('Trading 212 reader, every row type of a year', () => {
  const out = read([['h26.csv', history2026]]);

  it('reads without blocking issues', () => {
    expect(blocking(out)).toEqual([]);
  });

  it('turns the rows into events with true line numbers in the ids', () => {
    expect(out.events.map((e) => [e.id, e.type, e.instrument?.symbol])).toEqual([
      ['trading212:h26.csv:2', 'CASH', undefined],
      ['trading212:h26.csv:3', 'SELL', 'ACME'],
      ['trading212:h26.csv:4', 'DIVIDEND', 'ACME'],
      ['trading212:h26.csv:5', 'DIVIDEND', 'BETA'],
      ['trading212:h26.csv:6', 'INTEREST', 'TRADING 212'],
      ['trading212:h26.csv:7', 'SELL', 'BETA'],
      ['trading212:h26.csv:8', 'INTEREST', 'TRADING 212'],
    ]);
    expect(out.events.every((e) => e.source.broker === 'trading212' && e.source.file === 'h26.csv')).toBe(
      true,
    );
  });

  it('gives a sale its quantity, gross in the price currency, fees and an ISIN', () => {
    const sell = eventOf(out, 'trading212:h26.csv:3');
    expect(sell.time).toBe('2026-02-03T15:30:00.456Z');
    expect(sell.quantity).toBe('1.0000000000');
    expect(sell.gross).toEqual({ amount: '120', currency: 'USD' });
    expect(sell.fees).toEqual({ amount: '0.2', currency: 'EUR' });
    expect(sell.instrument).toEqual({ symbol: 'ACME', isin: 'US0000000001', name: 'Acme Corp' });
    expect(sell.price).toBeUndefined();
  });

  it('sums several fee columns of one currency', () => {
    const o = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,Acme Corp,2.0000000000,10.00,USD,20.00,USD,,,x1,0.10,USD,0.05,USD',
        ),
      ],
    ]);
    expect(eventOf(o, 'trading212:f.csv:3').fees).toEqual({ amount: '0.15', currency: 'USD' });
  });

  it('computes the dividend gross from shares and price and keeps the tax in its own currency', () => {
    const d = eventOf(out, 'trading212:h26.csv:4');
    expect(d.gross).toEqual({ amount: '0.75', currency: 'USD' });
    expect(d.taxWithheld).toEqual({ amount: '0.11', currency: 'USD' });
    expect(d.quantity).toBe('1.5000000000');
    const etf = eventOf(out, 'trading212:h26.csv:5');
    expect(etf.gross).toEqual({ amount: '3.00', currency: 'EUR' });
    expect(etf.taxWithheld).toEqual({ amount: '0', currency: 'EUR' });
  });

  it('adds each instrument once, the interest payer included', () => {
    expect(out.instruments).toEqual([
      { symbol: 'ACME', isin: 'US0000000001', name: 'Acme Corp' },
      { symbol: 'BETA', isin: 'IE0000000002', name: 'Beta ETF' },
      { symbol: 'TRADING 212', name: 'Trading 212', kind: 'other' },
    ]);
  });

  it('reads interest as INTEREST with the total as gross, the payer as instrument and a kind', () => {
    const cash = eventOf(out, 'trading212:h26.csv:6');
    expect(cash.type).toBe('INTEREST');
    expect(cash.time).toBe('2026-03-31T03:00:00Z');
    expect(cash.gross).toEqual({ amount: '0.12', currency: 'EUR' });
    expect(cash.interestKind).toBe('broker-cash');
    expect(cash.instrument).toEqual({ symbol: 'TRADING 212', name: 'Trading 212', kind: 'other' });
    expect(cash.taxWithheld).toBeUndefined();
    const lending = eventOf(out, 'trading212:h26.csv:8');
    expect(lending.gross).toEqual({ amount: '0.04', currency: 'EUR' });
    expect(lending.interestKind).toBe('securities-lending');
  });

  it('counts the data rows of the file', () => {
    expect(out.rowCounts['h26.csv']).toBe(7);
  });

  it('leaves out dividends of other years', () => {
    const o = read([['h25.csv', history2025]]);
    expect(o.events.filter((e) => e.type === 'DIVIDEND')).toEqual([]);
    expect(o.events.filter((e) => e.type === 'BUY').length).toBe(3);
  });
});

describe('Trading 212 reader, values', () => {
  it('keeps every digit of fractional shares and multiplies exactly', () => {
    const o = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,Acme Corp,0.1234567891,3.33,USD,0.41,USD,,,x1,,,,',
        ),
      ],
    ]);
    const buy = eventOf(o, 'trading212:f.csv:3');
    expect(buy.quantity).toBe('0.1234567891');
    expect(buy.gross).toEqual({ amount: '0.411111107703', currency: 'USD' });
  });

  it('converts pence (GBX) to pounds for price and fees, old-format headers included', () => {
    const o = read([['o.csv', oldFormat]], 2025);
    expect(blocking(o)).toEqual([]);
    const buy = eventOf(o, 'trading212:o.csv:3');
    expect(buy.gross).toEqual({ amount: '15.05', currency: 'GBP' });
    expect(buy.fees).toEqual({ amount: '0.14', currency: 'EUR' });
  });

  it('accepts order types in any case and refuses a name that only contains "buy"', () => {
    const ok = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'MARKET BUY,2026-02-03 10:00:00,US0000000001,ACME,Acme Corp,1,10.00,USD,10.00,USD,,,x1,,,,',
          'Stop limit sell,2026-02-04 10:00:00,US0000000001,ACME,Acme Corp,1,10.00,USD,10.00,USD,,,x2,,,,',
        ),
      ],
    ]);
    expect(ok.events.map((e) => e.type)).toEqual(['CASH', 'BUY', 'SELL']);
    const bad = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Buy the dip,2026-02-03 10:00:00,US0000000001,ACME,Acme Corp,1,10.00,USD,10.00,USD,,,x1,,,,',
        ),
      ],
    ]);
    expect(blocking(bad).map((i) => [i.code, i.source?.row, i.params['type']])).toEqual([
      ['unknown-row-type', 3, 'Buy the dip'],
    ]);
  });

  it('stops on row types the plan does not cover', () => {
    for (const action of ['Transfer in', 'Stock distribution', 'Spending cashback', 'Custody fee']) {
      const o = read([['f.csv', withRows(DEPOSIT, `${action},2026-02-03 10:00:00,,,,,,,1.00,EUR,,,x1,,,,`)]]);
      expect(
        blocking(o).map((i) => i.code),
        action,
      ).toEqual(['unknown-row-type']);
    }
  });

  it('refuses an invalid time, quantity, price, ISIN and ticker with file and row', () => {
    const rows: [string, string, string][] = [
      [
        'Market buy,2026-02-30 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,',
        'Time',
        '2026-02-30 10:00:00',
      ],
      [
        'Market buy,2026-02-03T10:00:00Z,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,',
        'Time',
        '2026-02-03T10:00:00Z',
      ],
      [
        'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,0,10.00,USD,10.00,USD,,,x1,,,,',
        'No. of shares',
        '0',
      ],
      [
        'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,1e1,USD,10.00,USD,,,x1,,,,',
        'Price / share',
        '1e1',
      ],
      [
        'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,usd,10.00,USD,,,x1,,,,',
        'Currency (Price / share)',
        'usd',
      ],
      ['Market buy,2026-02-03 10:00:00,XX1,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,', 'ISIN', 'XX1'],
      ['Market buy,2026-02-03 10:00:00,US0000000001,,A,1,10.00,USD,10.00,USD,,,x1,,,,', 'Ticker', ''],
    ];
    for (const [row, column, value] of rows) {
      const o = read([['f.csv', withRows(DEPOSIT, row)]]);
      expect(
        blocking(o).map((i) => [
          i.code,
          i.source?.file,
          i.source?.row,
          i.params['column'],
          i.params['value'],
        ]),
        column,
      ).toEqual([['invalid-value', 'f.csv', 3, column, value]]);
    }
  });

  it('stops on a row with the wrong number of cells', () => {
    const o = read([['f.csv', withRows(DEPOSIT, 'Market buy,2026-02-03 10:00:00,US0000000001')]]);
    expect(blocking(o).map((i) => [i.code, i.params['column']])).toEqual([['invalid-value', 'row']]);
  });
});

describe('Trading 212 reader, fees', () => {
  it('blocks fees in two currencies on one row', () => {
    const o = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,0.10,USD,0.05,GBP',
        ),
      ],
    ]);
    expect(blocking(o).map((i) => [i.code, i.source?.row, i.params['currencies']])).toEqual([
      ['t212-mixed-fee-currencies', 3, 'USD, GBP'],
    ]);
  });

  it('allows a fee in another currency than the price, and ignores zero fees', () => {
    const o = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,0.00,USD,0.05,GBP',
        ),
      ],
    ]);
    expect(blocking(o)).toEqual([]);
    expect(eventOf(o, 'trading212:f.csv:3').fees).toEqual({ amount: '0.05', currency: 'GBP' });
  });

  it('refuses a negative fee and a fee with no currency', () => {
    const negative = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,-0.10,USD,,',
        ),
      ],
    ]);
    expect(blocking(negative).map((i) => [i.code, i.params['column']])).toEqual([
      ['invalid-value', 'Transaction fee'],
    ]);
    const noCurrency = read([
      [
        'f.csv',
        withRows(
          DEPOSIT,
          'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,0.10,,,',
        ),
      ],
    ]);
    expect(blocking(noCurrency).map((i) => [i.code, i.params['column']])).toEqual([
      ['invalid-value', 'Currency (Transaction fee)'],
    ]);
  });
});

describe('Trading 212 reader, dividends', () => {
  const dividend = (extra: string): string =>
    withRows(DEPOSIT, `Dividend (Ordinary),2026-02-10 10:00:00,US0000000001,ACME,Acme Corp,${extra}`);

  it('accepts the listed dividend kinds, case-insensitive', () => {
    for (const kind of ['Dividend', 'ordinary', 'Dividends paid by foreign corporations', 'Bonus']) {
      const o = read([
        [
          'f.csv',
          withRows(
            DEPOSIT,
            `Dividend (${kind}),2026-02-10 10:00:00,US0000000001,ACME,A,2,0.50,USD,1.00,USD,,,,,,,`,
          ),
        ],
      ]);
      expect(blocking(o), kind).toEqual([]);
      expect(o.events.at(-1)?.type).toBe('DIVIDEND');
    }
  });

  it('stops on a dividend kind it does not know', () => {
    for (const kind of ['Return of capital', 'Property income', 'Tax exempted', 'Demerger']) {
      const o = read([
        [
          'f.csv',
          withRows(
            DEPOSIT,
            `Dividend (${kind}),2026-02-10 10:00:00,US0000000001,ACME,A,2,0.50,USD,1.00,USD,,,,,,,`,
          ),
        ],
      ]);
      expect(
        blocking(o).map((i) => [i.code, i.params['kind']]),
        kind,
      ).toEqual([['t212-dividend-not-supported', `Dividend (${kind})`]]);
    }
  });

  it('stops when the total does not match gross minus tax (price read wrongly)', () => {
    const o = read([['f.csv', dividend('2,0.50,USD,0.50,USD,0.10,USD,,,,,')]]);
    expect(blocking(o).map((i) => [i.code, i.source?.row, i.params])).toEqual([
      ['t212-dividend-mismatch', 3, { symbol: 'ACME', gross: '1.00', tax: '0.1', total: '0.50' }],
    ]);
  });

  it('accepts a total within 0.02 of gross minus tax', () => {
    const o = read([['f.csv', dividend('2,0.50,USD,0.89,USD,0.10,USD,,,,,')]]);
    expect(blocking(o)).toEqual([]);
  });

  it('does not compare when the total is in another currency', () => {
    const o = read([['f.csv', dividend('2,0.50,USD,0.50,EUR,0.10,USD,,,,,')]]);
    expect(blocking(o)).toEqual([]);
  });

  it('stops when the tax is in another currency than the price', () => {
    const o = read([['f.csv', dividend('2,0.50,USD,0.90,EUR,0.10,EUR,,,,,')]]);
    expect(blocking(o).map((i) => [i.code, i.params['symbol']])).toEqual([
      ['t212-dividend-tax-currency', 'ACME'],
    ]);
  });

  it('converts a dividend in pence', () => {
    const o = read([['f.csv', dividend('100,50,GBX,49.98,GBP,2.00,GBX,,,,,')]]);
    expect(blocking(o)).toEqual([]);
    const d = o.events.at(-1) as BrokerEvent;
    expect(d.gross).toEqual({ amount: '50.00', currency: 'GBP' });
    expect(d.taxWithheld).toEqual({ amount: '0.02', currency: 'GBP' });
  });

  it('needs the withholding columns when a dividend exists', () => {
    const text = [
      'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
      'Deposit,2026-01-02 09:00:00,,,,,,,100.00,EUR,d1',
      'Dividend (Ordinary),2026-02-10 10:00:00,US0000000001,ACME,A,2,0.50,USD,1.00,USD,',
    ].join('\n');
    const o = read([['f.csv', text]]);
    expect(blocking(o).map((i) => [i.code, i.params['missing']])).toEqual([
      ['header-mismatch', 'Withholding tax, Currency (Withholding tax)'],
    ]);
    const noDividend = read([['f.csv', text.split('\n').slice(0, 2).join('\n')]]);
    expect(blocking(noDividend)).toEqual([]);
  });
});

describe('Trading 212 reader, columns', () => {
  it('names a missing required column', () => {
    const o = read([
      ['f.csv', HEADER.replace('Name,', 'Nom,') + '\n' + DEPOSIT.replace(',,,,,,,', ',,,,,,,')],
    ]);
    expect(blocking(o).map((i) => [i.code, i.params['missing']])).toEqual([['header-mismatch', 'Name']]);
  });

  it('stops on an unknown column with a value, once, naming file and row', () => {
    const text = [
      HEADER + ',Mystery tax',
      DEPOSIT + ',',
      'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,,0.50',
      'Market buy,2026-02-04 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x2,,,,,0.60',
    ].join('\n');
    const o = read([['f.csv', text]]);
    expect(blocking(o).map((i) => [i.code, i.source?.file, i.source?.row, i.params['column']])).toEqual([
      ['t212-unknown-column', 'f.csv', 3, 'Mystery tax'],
    ]);
  });

  it('ignores an unknown column that is empty in every row', () => {
    const text = [
      HEADER + ',Mystery',
      DEPOSIT + ',',
      'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,,',
    ].join('\n');
    expect(blocking(read([['f.csv', text]]))).toEqual([]);
  });

  it('ignores the informational columns even when they have values', () => {
    expect(blocking(read([['h26.csv', history2026]]))).toEqual([]);
    expect(blocking(read([['o.csv', oldFormat]], 2025))).toEqual([]);
  });
});

describe('Trading 212 reader, interest', () => {
  const interest = (
    total: string,
    currency: string,
    tax = '',
    taxCurrency = '',
    action = 'Interest on cash',
  ) => `${action},2026-04-30 03:00:00,,,,,,,${total},${currency},${tax},${taxCurrency},i1,,,,`;
  const one = (row: string): ReaderOutput => read([['i.csv', withRows(DEPOSIT, row)]]);

  it('keeps the currency of the total and takes pence as pounds', () => {
    const usd = eventOf(one(interest('1.50', 'USD')), 'trading212:i.csv:3');
    expect(usd.gross).toEqual({ amount: '1.5', currency: 'USD' });
    const pence = eventOf(one(interest('50', 'GBX')), 'trading212:i.csv:3');
    expect(pence.gross).toEqual({ amount: '0.5', currency: 'GBP' });
  });

  it('reads withholding tax in the currency of the interest, and leaves out a zero one', () => {
    const taxed = eventOf(one(interest('1.50', 'EUR', '0.30', 'EUR')), 'trading212:i.csv:3');
    expect(taxed.taxWithheld).toEqual({ amount: '0.3', currency: 'EUR' });
    const zero = eventOf(one(interest('1.50', 'EUR', '0', 'EUR')), 'trading212:i.csv:3');
    expect(zero.taxWithheld).toBeUndefined();
  });

  it('gives no event for exactly zero interest', () => {
    const o = one(interest('0.00', 'EUR'));
    expect(blocking(o)).toEqual([]);
    expect(o.events.filter((e) => e.type === 'INTEREST')).toEqual([]);
  });

  it('stops on a negative or unreadable total and on a bad currency, naming the column', () => {
    const cases: [string, string, string, string][] = [
      [interest('-0.12', 'EUR'), 'Total', '-0.12', 'invalid-value'],
      [interest('abc', 'EUR'), 'Total', 'abc', 'invalid-value'],
      [interest('0.12', 'euro'), 'Currency (Total)', 'euro', 'invalid-value'],
      [interest('0.12', 'EUR', '-0.01', 'EUR'), 'Withholding tax', '-0.01', 'invalid-value'],
      [interest('0.12', 'EUR', '0.01', 'USD'), 'Currency (Withholding tax)', 'USD', 'invalid-value'],
      [interest('0.00', 'EUR', '0.01', 'EUR'), 'Total', '0.00', 'invalid-value'],
    ];
    for (const [row, column, value, code] of cases) {
      const o = one(row);
      expect(
        blocking(o).map((i) => [i.code, i.source?.row, i.params['column'], i.params['value']]),
        row,
      ).toEqual([[code, 3, column, value]]);
    }
  });

  it('leaves out interest of earlier years', () => {
    const o = read([
      ['i.csv', withRows(DEPOSIT, interest('0.12', 'EUR').replace('2026-04-30', '2025-04-30'))],
    ]);
    expect(o.events.filter((e) => e.type === 'INTEREST')).toEqual([]);
  });
});

describe('Trading 212 reader, splits', () => {
  it('pairs a close and an open row of the normal layout', () => {
    const o = read([['s.csv', splits]]);
    expect(blocking(o)).toEqual([]);
    const split = o.events.find((e) => e.type === 'SPLIT') as BrokerEvent;
    expect(split.quantityBefore).toBe('2.0000000000');
    expect(split.quantityAfter).toBe('8.0000000000');
    expect(split.instrument).toEqual({ symbol: 'GAMMA', isin: 'US0000000003', name: 'Gamma Inc' });
    expect(split.id).toBe('trading212:s.csv:5');
  });

  it('reads the shifted layout', () => {
    const o = read([['s.csv', splitsShifted]]);
    expect(blocking(o)).toEqual([]);
    const split = o.events.find((e) => e.type === 'SPLIT') as BrokerEvent;
    expect([split.quantityBefore, split.quantityAfter]).toEqual(['2.0000000000', '8.0000000000']);
  });

  it('stops on a close without an open, and on any other layout', () => {
    const lines = splits.trimEnd().split('\n');
    const closeOnly = [...lines.slice(0, 4)].join('\n');
    const o = read([['s.csv', closeOnly]]);
    expect(blocking(o).map((i) => [i.code, i.source?.row, i.params['symbol']])).toEqual([
      ['t212-split-unpaired', 4, 'GAMMA'],
    ]);
    const odd = splits.replace(
      'Stock split open,2026-06-01 06:00:10,US0000000003,GAMMA,Gamma Inc,8.0000000000,,',
      'Stock split open,2026-06-01 06:00:10,US0000000003,GAMMA,Gamma Inc,,5.00,USD',
    );
    const o2 = read([['s.csv', odd]]);
    expect(blocking(o2).map((i) => i.code)).toEqual(['t212-split-unpaired', 't212-split-unpaired']);
  });

  // A reverse split that changes the ISIN: the new shares have another one.
  const newIsin = splits.replace(
    'Stock split open,2026-06-01 06:00:10,US0000000003',
    'Stock split open,2026-06-01 06:00:10,US0000000004',
  );

  it('pairs a close and an open row of two ISINs by ticker, and gives the split the new ISIN', () => {
    const o = read([['s.csv', newIsin]]);
    expect(blocking(o)).toEqual([]);
    const split = o.events.filter((e) => e.type === 'SPLIT');
    expect(split.map((e) => [e.instrument?.isin, e.quantityBefore, e.quantityAfter])).toEqual([
      ['US0000000004', '2.0000000000', '8.0000000000'],
    ]);
  });

  it('does not pair by ticker when more than one row of a side is left', () => {
    const close = newIsin.split('\n').find((line) => line.startsWith('Stock split close')) as string;
    const two = `${newIsin.trimEnd()}\n${close.replace('US0000000003', 'US0000000005')}\n`;
    const o = read([['s.csv', two]]);
    expect(blocking(o).map((i) => i.code)).toEqual(Array(3).fill('t212-split-unpaired'));
  });

  it('does not pair rows of different minutes', () => {
    const later = splits.replace(
      'Stock split open,2026-06-01 06:00:10',
      'Stock split open,2026-06-01 06:02:10',
    );
    expect(blocking(read([['s.csv', later]])).map((i) => i.code)).toEqual([
      't212-split-unpaired',
      't212-split-unpaired',
    ]);
  });
});

describe('Trading 212 reader, several files', () => {
  it('counts a row that is in two exports once', () => {
    const overlap2026 = history2026.replace(
      'Deposit,2026-01-05',
      'Market buy,2025-05-06 08:15:00,IE0000000002,BETA,Beta ETF,10.0000000000,20.00,EUR,Not available,,EUR,200.00,EUR,,,,EOF0000000003,,,,\nDeposit,2026-01-05',
    );
    const out = read([
      ['h25.csv', history2025],
      ['h26.csv', overlap2026],
    ]);
    expect(blocking(out)).toEqual([]);
    const betaBuys = out.events.filter((e) => e.type === 'BUY' && e.instrument?.symbol === 'BETA');
    expect(betaBuys.map((e) => e.source.file)).toEqual(['h25.csv']);
  });

  it('counts a row twice when one file has it twice', () => {
    const row = 'Market buy,2026-02-03 10:00:00,US0000000001,ACME,A,1,10.00,USD,10.00,USD,,,x1,,,,';
    const out = read([['f.csv', withRows(DEPOSIT, row, row)]]);
    expect(out.events.filter((e) => e.type === 'BUY').length).toBe(2);
    const two = read([
      ['f.csv', withRows(DEPOSIT, row, row)],
      ['g.csv', withRows(DEPOSIT, row, row)],
    ]);
    expect(two.events.filter((e) => e.type === 'BUY').length).toBe(2);
  });

  it('warns when the earliest row of all files is not a deposit', () => {
    const out = read([['h26.csv', history2026.replace(/^Deposit,2026-01-05.*\n/m, '')]]);
    const warnings = out.issues.filter((i) => i.code === 't212-history-may-be-partial');
    expect(warnings).toEqual([
      {
        severity: 'warning',
        code: 't212-history-may-be-partial',
        source: { broker: 'trading212', file: 'h26.csv', row: 2 },
        params: { date: '2026-02-03' },
      },
    ]);
  });

  it('does not warn when the earliest row over all files is a deposit', () => {
    const out = read([
      ['h25.csv', history2025],
      ['h26.csv', history2026],
    ]);
    expect(out.issues.filter((i) => i.code === 't212-history-may-be-partial')).toEqual([]);
    expect(out.events.length).toBe(4 + 7);
  });

  it('does not warn when the user set a start date, and skips earlier rows with a notice', () => {
    const out = read([['h26.csv', history2026.replace(/^Deposit,2026-01-05.*\n/m, '')]], 2026, '2026-03-01');
    expect(out.issues.filter((i) => i.code === 't212-history-may-be-partial')).toEqual([]);
    expect(out.issues.filter((i) => i.code === 'history-start-applied')).toEqual([
      {
        severity: 'warning',
        code: 'history-start-applied',
        source: { broker: 'trading212', file: '', row: 0 },
        params: { broker: 'Trading 212', date: '2026-03-01', count: '2' },
      },
    ]);
    expect(out.events.map((e) => e.id)).toEqual([
      'trading212:h26.csv:4',
      'trading212:h26.csv:5',
      'trading212:h26.csv:6',
      'trading212:h26.csv:7',
    ]);
    expect(trading212.supportsStartDate).toBe(true);
  });
});

describe('Trading 212 reader, euro account buying a US share', () => {
  it('gives the purchase its dollar price and euro fee', () => {
    const header =
      'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID,Currency conversion fee,Currency (Currency conversion fee)';
    const text = [
      header,
      'Deposit,2026-01-02 09:00:00,,,,,,,500.00,EUR,d1,,',
      'Market buy,2026-01-05 15:00:00,US0000000001,ACME,Acme Corp,2,100.00,USD,171.77,EUR,EOF1,0.30,EUR',
    ].join('\n');
    const out = read([['f.csv', text]]);
    expect(blocking(out)).toEqual([]);
    expect(eventOf(out, 'trading212:f.csv:3')).toMatchObject({
      gross: { amount: '200', currency: 'USD' },
      fees: { amount: '0.3', currency: 'EUR' },
    });
  });
});
