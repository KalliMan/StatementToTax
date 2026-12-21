import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { DetectedFile, ReaderOutput } from '../types';
import { revolut } from './index';
import statementText from './fixtures/account-statement.csv?raw';
import pnlEurText from './fixtures/pnl-eur.csv?raw';
import pnlUsdText from './fixtures/pnl-usd.csv?raw';
import cryptoText from './fixtures/crypto-statement.csv?raw';

const STATEMENT = 'account-statement.csv';

function detected(name: string, text: string): DetectedFile {
  const bytes = new TextEncoder().encode(text);
  const kind = revolut.detect({ name, bytes, text });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text, brokerId: 'revolut', kind };
}

function read(statement: string | null, pnl: string | null = pnlUsdText, taxYear = 2026): ReaderOutput {
  const files = statement === null ? [] : [detected(STATEMENT, statement)];
  if (pnl !== null) files.push(detected('pnl.csv', pnl));
  return revolut.read(files, { taxYear });
}

function eventOf(out: ReaderOutput, id: string): BrokerEvent {
  const found = out.events.find((e) => e.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
}

const blocking = (out: ReaderOutput): Issue[] => out.issues.filter((i) => i.severity === 'blocking');
// The shared fixture starts with a transfer row, not a top-up: the "may be partial" warning is tested on its own.
const issuesOf = (out: ReaderOutput): Issue[] =>
  out.issues.filter((i) => i.code !== 'revolut-statement-may-be-partial');

describe('Revolut file detection', () => {
  it('recognises the account statement and the P&L statement', () => {
    expect(detected(STATEMENT, statementText).kind).toBe('account-statement');
    expect(detected('pnl.csv', pnlUsdText).kind).toBe('pnl-statement');
  });

  it('does not recognise other text', () => {
    const text = 'name,age\nAnna,3\n';
    expect(revolut.detect({ name: 'x.csv', bytes: new Uint8Array(), text })).toBeNull();
    expect(revolut.detect({ name: 'x.csv', bytes: new Uint8Array(), text: null })).toBeNull();
  });
});

describe('Revolut reader, account statement with the USD P&L', () => {
  const out = read(statementText);

  it('turns the rows into events in time order, with true line numbers in the ids', () => {
    expect(out.events.map((e) => [e.id, e.type, e.instrument?.symbol])).toEqual([
      [`revolut:${STATEMENT}:2`, 'INTERNAL_TRANSFER', 'MSFT'],
      [`revolut:${STATEMENT}:3`, 'CASH', undefined],
      [`revolut:${STATEMENT}:4`, 'BUY', 'AAPL'],
      [`revolut:${STATEMENT}:5`, 'BUY', 'MSFT'],
      [`revolut:${STATEMENT}:6`, 'SELL', 'AAPL'],
      [`revolut:${STATEMENT}:7`, 'FEE', undefined],
      [`revolut:${STATEMENT}:8`, 'DIVIDEND', 'MSFT'],
      [`revolut:${STATEMENT}:9`, 'SPLIT', 'AAPL'],
    ]);
    expect(out.events.every((e) => e.source.broker === 'revolut' && e.source.file === STATEMENT)).toBe(true);
  });

  it('reads quantities and total amounts, never the price or the FX rate', () => {
    const buyAapl = eventOf(out, `revolut:${STATEMENT}:4`);
    expect(buyAapl.quantity).toBe('2');
    expect(buyAapl.gross).toEqual({ amount: '400.00', currency: 'USD' });
    expect(buyAapl.price).toBeUndefined();
    const buyMsft = eventOf(out, `revolut:${STATEMENT}:5`);
    expect(buyMsft.quantity).toBe('0.5');
    expect(buyMsft.gross).toEqual({ amount: '200.00', currency: 'USD' });
    const sell = eventOf(out, `revolut:${STATEMENT}:6`);
    expect(sell.quantity).toBe('1');
    expect(sell.gross).toEqual({ amount: '249.50', currency: 'USD' });
  });

  it('takes the dividend gross and tax from the P&L', () => {
    const dividend = eventOf(out, `revolut:${STATEMENT}:8`);
    expect(dividend.net).toEqual({ amount: '0.38', currency: 'USD' });
    expect(dividend.gross).toEqual({ amount: '0.45', currency: 'USD' });
    expect(dividend.taxWithheld).toEqual({ amount: '0.07', currency: 'USD' });
  });

  it('keeps the quantity before and after a split from the running Revolut quantity', () => {
    const split = eventOf(out, `revolut:${STATEMENT}:9`);
    expect(split.quantityBefore).toBe('1');
    expect(split.quantityAfter).toBe('2');
    expect(split.needsReview).toBeUndefined();
  });

  it('emits no event for two cancelling tax corrections', () => {
    expect(out.events.some((e) => e.source.row >= 10)).toBe(false);
  });

  it('returns the instruments of the P&L', () => {
    expect(out.instruments).toContainEqual({
      symbol: 'AAPL',
      isin: 'US0378331005',
      name: 'Apple Inc',
      country: 'US',
    });
    expect(out.instruments).toContainEqual({
      symbol: 'MSFT',
      isin: 'US5949181045',
      name: 'Microsoft Corp',
      country: 'US',
    });
  });

  it('has no issues and counts the data rows', () => {
    expect(issuesOf(out)).toEqual([]);
    expect(out.rowCounts[STATEMENT]).toBe(10);
    expect(out.rowCounts['pnl.csv']).toBe(2);
    expect(out.openQuestionUses).toEqual([]);
  });
});

describe('Revolut reader, dividends', () => {
  it('derives gross and tax from the withholding ratio when the P&L is in another currency', () => {
    const out = read(statementText, pnlEurText);
    expect(issuesOf(out)).toEqual([]);
    const dividend = eventOf(out, `revolut:${STATEMENT}:8`);
    expect(dividend.gross).toEqual({ amount: '0.45', currency: 'USD' });
    expect(dividend.taxWithheld).toEqual({ amount: '0.07', currency: 'USD' });
    expect(out.openQuestionUses).toEqual([
      {
        id: 'revolut-dividend-gross',
        option: 'derive-from-withholding-ratio',
        eventIds: [`revolut:${STATEMENT}:8`],
      },
    ]);
  });

  it('blocks a P&L file without an account statement', () => {
    const out = read(null, pnlUsdText);
    expect(blocking(out).map((i) => i.code)).toEqual(['revolut-statement-missing']);
  });

  it('blocks tax-year dividends when there is no P&L file', () => {
    const out = read(statementText, null);
    expect(blocking(out).map((i) => i.code)).toEqual(['revolut-pnl-missing']);
  });

  it('skips dividends outside the tax year without needing the P&L', () => {
    const old = statementText.replace(
      '2026-01-12T14:00:00.000Z,MSFT,DIVIDEND',
      '2025-01-12T14:00:00.000Z,MSFT,DIVIDEND',
    );
    const out = read(old, null);
    expect(issuesOf(out)).toEqual([]);
    expect(out.events.some((e) => e.type === 'DIVIDEND')).toBe(false);
  });

  it('blocks a dividend that the P&L does not contain', () => {
    const other = pnlUsdText.replace('2026-01-12,MSFT', '2026-01-13,MSFT');
    const out = read(statementText, other);
    expect(blocking(out)).toEqual([
      {
        severity: 'blocking',
        code: 'revolut-dividend-unmatched',
        source: { broker: 'revolut', file: STATEMENT, row: 8 },
        params: { symbol: 'MSFT', date: '2026-01-12' },
      },
    ]);
  });

  it('blocks when the net amounts differ in the same currency', () => {
    const out = read(statementText, pnlUsdText.replace('0.38 USD', '0.40 USD'));
    expect(blocking(out)).toHaveLength(1);
    expect(blocking(out)[0]).toMatchObject({
      code: 'revolut-dividend-mismatch',
      params: { symbol: 'MSFT', date: '2026-01-12', statementNet: '0.38', pnlNet: '0.40' },
    });
  });

  it('counts identical P&L rows from several files once', () => {
    const files = [
      detected(STATEMENT, statementText),
      detected('a.csv', pnlUsdText),
      detected('b.csv', pnlUsdText),
    ];
    const out = revolut.read(files, { taxYear: 2026 });
    expect(issuesOf(out)).toEqual([]);
  });
});

describe('Revolut reader, tax corrections', () => {
  it('blocks a correction that nothing cancels', () => {
    const one = statementText.replace(/^2026-01-14T09:00:01.*\n/m, '');
    const out = read(one);
    expect(blocking(out)).toHaveLength(1);
    expect(blocking(out)[0]).toMatchObject({
      code: 'revolut-tax-correction',
      source: { row: 10 },
      params: { symbol: 'MSFT', amount: '-0.05' },
    });
  });

  it('ignores corrections outside the tax year', () => {
    const one = statementText
      .replace(/^2026-01-14T09:00:01.*\n/m, '')
      .replace('2026-01-14T09:00:00.000Z,MSFT,DIVIDEND TAX', '2025-01-14T09:00:00.000Z,MSFT,DIVIDEND TAX');
    expect(issuesOf(read(one))).toEqual([]);
  });
});

describe('Revolut currency exchange rows', () => {
  it('reads an automatic exchange as cash with no instrument and no issue', () => {
    const out = read(
      `${statementText}2026-02-01T10:00:00.000Z,EURUSD,EXCHANGED TO USD,,USD 1.10,USD 150.00,USD,1.1000\n`,
    );
    expect(issuesOf(out)).toEqual([]);
    const event = eventOf(out, `revolut:${STATEMENT}:12`);
    expect(event.type).toBe('CASH');
    expect(event.instrument).toBeUndefined();
    expect(event.net).toEqual({ amount: '150.00', currency: 'USD' });
  });

  it('accepts an exchange to any currency code', () => {
    const out = read(
      `${statementText}2026-02-01T10:00:00.000Z,USDEUR,EXCHANGED TO EUR,,EUR 0.90,EUR 90.00,EUR,1\n`,
    );
    expect(issuesOf(out)).toEqual([]);
  });
});

describe('Revolut reader, things it must not guess', () => {
  it('stops on an unknown row type', () => {
    const out = read(`${statementText}2026-02-01T10:00:00.000Z,AAPL,SPINOFF,1,,USD 0,USD,1.16\n`);
    expect(blocking(out)).toEqual([
      {
        severity: 'blocking',
        code: 'unknown-row-type',
        source: { broker: 'revolut', file: STATEMENT, row: 12 },
        params: { type: 'SPINOFF' },
      },
    ]);
  });

  it('stops on a renamed column', () => {
    const out = read(statementText.replace('Date,Ticker,', 'Date,Symbol,'));
    expect(out.events).toEqual([]);
    expect(blocking(out)).toHaveLength(1);
    expect(blocking(out)[0]).toMatchObject({
      code: 'header-mismatch',
      params: { missing: 'Ticker', unexpected: 'Symbol' },
    });
  });

  it('stops on an extra column', () => {
    const lines = statementText.trimEnd().split('\n');
    const withExtra = lines.map((line, i) => (i === 0 ? `${line},Extra` : `${line},x`)).join('\n');
    const out = read(withExtra);
    expect(blocking(out)[0]).toMatchObject({
      code: 'header-mismatch',
      params: { missing: '', unexpected: 'Extra' },
    });
  });

  it('stops on a malformed amount, naming the column and the line', () => {
    const out = read(statementText.replace('USD 249.50', '"USD 1,249"'));
    expect(blocking(out)).toEqual([
      {
        severity: 'blocking',
        code: 'invalid-value',
        source: { broker: 'revolut', file: STATEMENT, row: 6 },
        params: { column: 'Total Amount', value: 'USD 1,249' },
      },
    ]);
  });

  it('stops on a currency mark that disagrees with the Currency column', () => {
    const out = read(statementText.replace('USD 249.50,USD', 'USD 249.50,EUR'));
    expect(blocking(out)[0]).toMatchObject({ code: 'invalid-value', params: { column: 'Total Amount' } });
  });

  it('stops on a zero quantity', () => {
    const out = read(statementText.replace('BUY - MARKET,2,', 'BUY - MARKET,0,'));
    expect(blocking(out)[0]).toMatchObject({
      code: 'invalid-value',
      params: { column: 'Quantity', value: '0' },
    });
  });

  it('stops on a split when no shares are held', () => {
    const out = read(statementText.replace('AAPL,STOCK SPLIT', 'XYZ,STOCK SPLIT'));
    expect(blocking(out)[0]).toMatchObject({ code: 'invalid-value', params: { column: 'Quantity' } });
  });

  it('reads rows in time order whatever their order in the file', () => {
    const lines = statementText.trimEnd().split('\n');
    const reversed = [lines[0], ...lines.slice(1).reverse()].join('\n') + '\n';
    const out = read(reversed);
    expect(issuesOf(out)).toEqual([]);
    const split = out.events.find((e) => e.type === 'SPLIT');
    expect(split?.quantityBefore).toBe('1');
    expect(split?.quantityAfter).toBe('2');
  });

  it('marks a split for review when a trade of the same ticker falls on the split day', () => {
    const extra = `${statementText}2026-01-13T08:00:00.000Z,AAPL,BUY - MARKET,1,USD 250.00,USD 250.00,USD,1.16\n`;
    const out = read(extra);
    expect(out.events.find((e) => e.type === 'SPLIT')?.needsReview).toBe('split-same-day');
  });

  it('stops on several account statements', () => {
    const files = [
      detected(STATEMENT, statementText),
      detected('second.csv', statementText),
      detected('pnl.csv', pnlUsdText),
    ];
    const out = revolut.read(files, { taxYear: 2026 });
    expect(blocking(out).map((i) => i.code)).toEqual(['revolut-multiple-statements']);
  });

  it('reports a malformed P&L header', () => {
    const out = read(statementText, pnlUsdText.replace('Security name,ISIN', 'Name,ISIN'));
    expect(blocking(out)[0]).toMatchObject({
      code: 'header-mismatch',
      params: { file: 'pnl.csv', missing: 'Security name', unexpected: 'Name' },
    });
  });

  it('keeps true line numbers when a quoted cell contains a line break', () => {
    const text = statementText.replace('AAPL,SELL - MARKET', '"A\nB",SELL - MARKET');
    const out = read(text);
    // The broken cell adds a line: the rows after it are one line further down.
    expect(out.events.find((e) => e.type === 'FEE')?.source.row).toBe(8);
  });
});

describe('Revolut reader, a statement that may not cover the whole period', () => {
  const header = 'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate';
  const topUp = '2026-01-05T10:00:00.000Z,,CASH TOP-UP,,,USD 1000,USD,1.16';
  const buy = '2026-01-06T10:00:00.000Z,ACME,BUY - MARKET,1,USD 100.00,USD 100.00,USD,1.16';
  const partial = (out: ReaderOutput): Issue[] =>
    out.issues.filter((i) => i.code === 'revolut-statement-may-be-partial');

  it('gives no warning when the first row is a cash top-up', () => {
    expect(partial(read(`${header}\n${topUp}\n${buy}\n`, null))).toEqual([]);
  });

  it('warns once, with the date and the row, when the first row is a trade', () => {
    const out = read(`${header}\n${buy}\n${topUp.replace('2026-01-05', '2026-01-07')}\n`, null);
    expect(partial(out)).toEqual([
      {
        severity: 'warning',
        code: 'revolut-statement-may-be-partial',
        source: { broker: 'revolut', file: STATEMENT, row: 2 },
        params: { date: '2026-01-06' },
      },
    ]);
  });

  it('looks at the first row in time order, not in file order', () => {
    const out = read(`${header}\n${buy}\n${topUp}\n`, null);
    expect(partial(out)).toEqual([]);
  });

  it('gives no warning when the top-up comes seconds after the first buy on the same day', () => {
    const buyFirst = '2026-01-05T09:59:58.000Z,ACME,BUY - MARKET,1,USD 100.00,USD 100.00,USD,1.16';
    expect(partial(read(`${header}\n${buyFirst}\n${topUp}\n`, null))).toEqual([]);
  });

  it('gives no warning when a history start date is set', () => {
    const file = detected(STATEMENT, `${header}\n${buy}\n`);
    const out = revolut.read([file], { taxYear: 2026, startDate: '2025-06-01' });
    expect(partial(out)).toEqual([]);
  });
});

describe('Revolut crypto statement', () => {
  const NB = '\u202f';
  const HEADER = 'Symbol,Type,Quantity,Price,Value,Fees,Date';
  const CRYPTO = 'crypto-statement.csv';
  const cryptoRead = (text: string): ReaderOutput =>
    revolut.read([detected(CRYPTO, text)], { taxYear: 2026 });

  it('is recognised by its exact header', () => {
    expect(detected(CRYPTO, cryptoText).kind).toBe('crypto-statement');
    expect(
      revolut.detect({ name: 'x.csv', bytes: new Uint8Array(), text: 'Symbol,Type,Quantity\nBTC,Buy,1\n' }),
    ).toBeNull();
  });

  const out = cryptoRead(cryptoText);

  it('turns the rows into events in time order, with true line numbers and no tax rules', () => {
    expect(blocking(out)).toEqual([]);
    expect(out.events.map((e) => [e.source.row, e.type, e.instrument?.symbol, e.quantity])).toEqual([
      [4, 'BUY', 'CRYPTO:MATIC', '100'],
      [2, 'BUY', 'CRYPTO:BTC', '0.5'],
      [3, 'BUY', 'CRYPTO:BTC', '0.5'],
      [5, 'BUY', 'CRYPTO:POL', '100'],
      [7, 'SELL', 'CRYPTO:MATIC', '100'],
      [6, 'SELL', 'CRYPTO:BTC', '0.4'],
      [8, 'REWARD', 'CRYPTO:ETH', '0.01'],
      [9, 'TRANSFER_OUT', 'CRYPTO:BTC', '0.1'],
    ]);
    expect(out.events.every((e) => e.instrument?.kind === 'crypto')).toBe(true);
    expect(out.rowCounts[CRYPTO]).toBe(8);
  });

  it('keeps Value as the gross and the fee on top of it', () => {
    const buy = eventOf(out, `revolut:${CRYPTO}:2`);
    expect(buy.gross).toEqual({ amount: '10000.00', currency: 'EUR' });
    expect(buy.fees).toEqual({ amount: '15.00', currency: 'EUR' });
    expect(buy.time).toBe('2026-02-02T10:00:00Z');
  });

  it('reads leva amounts with a code after the number', () => {
    const text = `${HEADER}\nBTC,Buy,0.5,"20,000.00 BGN","10,000.00 BGN",15.00 BGN,"Jun 3, 2025, 4:05:06${NB}PM"\n`;
    const result = cryptoRead(text);
    expect(blocking(result)).toEqual([]);
    expect(result.events[0]?.gross).toEqual({ amount: '10000.00', currency: 'BGN' });
    expect(result.events[0]?.fees).toEqual({ amount: '15.00', currency: 'BGN' });
  });

  it('offers a same-second buy and sell without fees as a possible token migration', () => {
    expect(out.migrationCandidates).toEqual([
      expect.objectContaining({
        sellEventId: `revolut:${CRYPTO}:7`,
        buyEventId: `revolut:${CRYPTO}:5`,
        fromQuantity: '100',
        toQuantity: '100',
      }),
    ]);
  });

  it('does not offer a pair whose values differ or that has a fee', () => {
    const t = `"Feb 10, 2026, 12:00:00${NB}PM"`;
    const apart = `${HEADER}\nPOL,Buy,100,€0.90,€90.00,€0,${t}\nMATIC,Sell,100,€0.60,€60.00,€0,${t}\n`;
    expect(cryptoRead(apart).migrationCandidates ?? []).toEqual([]);
    const fee = `${HEADER}\nPOL,Buy,100,€0.60,€60.00,€0.10,${t}\nMATIC,Sell,100,€0.60,€60.00,€0,${t}\n`;
    expect(cryptoRead(fee).migrationCandidates ?? []).toEqual([]);
  });

  it('stops on a row type it does not know, naming the row and the type', () => {
    const text = `${HEADER}\nBTC,Gift,1,,,,"Feb 10, 2026, 12:00:00${NB}PM"\n`;
    const result = cryptoRead(text);
    expect(blocking(result).map((i) => [i.code, i.source?.row, i.params.type])).toEqual([
      ['unknown-row-type', 2, 'Gift'],
    ]);
  });

  it('reads an incoming transfer as TRANSFER_IN, to be paired or given a cost later', () => {
    const text = `${HEADER}\nBTC,Receive,1,,,,"Feb 10, 2026, 12:00:00${NB}PM"\n`;
    const result = cryptoRead(text);
    expect(blocking(result)).toEqual([]);
    expect(result.events.map((e) => [e.type, e.instrument?.symbol, e.quantity])).toEqual([
      ['TRANSFER_IN', 'CRYPTO:BTC', '1'],
    ]);
  });

  it('stops on an unknown currency, a bad date and a bad quantity', () => {
    const t = `"Feb 10, 2026, 12:00:00${NB}PM"`;
    const text = [
      HEADER,
      `BTC,Buy,1,"1.00 CHF","1.00 CHF",0,${t}`,
      'BTC,Buy,1,€1.00,€1.00,0,"10/02/2026"',
      `BTC,Buy,abc,€1.00,€1.00,0,${t}`,
    ].join('\n');
    expect(blocking(cryptoRead(text)).map((i) => [i.code, i.source?.row, i.params.column])).toEqual([
      ['invalid-value', 2, 'Value'],
      ['invalid-value', 3, 'Date'],
      ['invalid-value', 4, 'Quantity'],
    ]);
  });

  it('does not warn about a late-evening euro row that stays in the same tax year', () => {
    const text = `${HEADER}\nBTC,Buy,1,€1.00,€1.00,0,"Feb 10, 2026, 11:30:00${NB}PM"\n`;
    expect(cryptoRead(text).issues).toEqual([]);
  });

  it('warns once, for the whole file, when the time zone would change the tax year', () => {
    const t = (day: string) => `"Dec ${day}, 2026, 11:30:00${NB}PM"`;
    const text = `${HEADER}\nBTC,Buy,1,€1.00,€1.00,0,${t('31')}\nBTC,Buy,1,€1.00,€1.00,0,${t('31')}\nBTC,Buy,1,€1.00,€1.00,0,${t('30')}\n`;
    const result = cryptoRead(text);
    expect(blocking(result)).toEqual([]);
    expect(result.issues.map((i) => [i.severity, i.code, i.source?.row, i.params.count])).toEqual([
      ['warning', 'revolut-crypto-time-near-midnight', 2, '2'],
    ]);
  });

  it('warns when a foreign-currency row could fall on another day, so another BNB rate', () => {
    const text = `${HEADER}\nBTC,Buy,1,$1.00,$1.00,0,"Feb 10, 2026, 11:30:00${NB}PM"\n`;
    expect(cryptoRead(text).issues.map((i) => i.code)).toEqual(['revolut-crypto-time-near-midnight']);
  });

  it('refuses a changed header', () => {
    const text = 'Symbol,Type,Quantity,Price,Value,Fees\nBTC,Buy,1,€1,€1,0\n';
    expect(revolut.detect({ name: 'x.csv', bytes: new Uint8Array(), text })).toBeNull();
  });
});
