import { sofiaDate, yearOf } from '../../core/dates';
import { Dec, fmt2, round2 } from '../../core/decimal';
import type { BrokerEvent, EventType, Instrument, InterestKind, Money } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseQuantity } from '../shared/amounts';
import { parseCsv } from '../shared/csv';
import { findColumns } from '../shared/headers';
import { rowIssue } from '../shared/issues';
import type { DetectedFile } from '../types';

export const BROKER = 'trading212';

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const AMOUNT = /^-?\d+(\.\d+)?$/;
const CURRENCY = /^[A-Z]{3}$/;
const TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(\.\d{1,9})?$/;
const SHIFTED_ORDER_ID = /^EOF\d+$/;

/** Columns a row of any type is read from. */
const REQUIRED = {
  action: ['Action'],
  time: ['Time'],
  isin: ['ISIN'],
  ticker: ['Ticker'],
  name: ['Name'],
  shares: ['No. of shares'],
  price: ['Price / share'],
  priceCurrency: ['Currency (Price / share)'],
  id: ['ID'],
} as const;

/** Columns that are the header of the detection: all of them must be there. */
export const DETECTION_COLUMNS = [
  'Action',
  'Time',
  'ISIN',
  'Ticker',
  'No. of shares',
  'Price / share',
  'Currency (Price / share)',
] as const;

/** Fees that add to the cost of a buy and reduce the price of a sale. */
const FEE_NAMES = [
  'Currency conversion fee',
  'Transaction fee',
  'Finra fee',
  'French transaction tax',
  'Stamp duty reserve tax',
  'Stamp duty',
] as const;

/** Informational columns, never used for any number. A name with a fixed currency '(XXX)' is matched by its base. */
const IGNORED = new Set([
  'Exchange rate',
  'Result',
  'Currency (Result)',
  'Notes',
  'Merchant name',
  'Merchant category',
  'Currency conversion from amount',
  'Currency (Currency conversion from amount)',
  'Currency conversion to amount',
  'Currency (Currency conversion to amount)',
  'Deposit fee',
  'Currency (Deposit fee)',
]);
const IGNORED_WITH_CURRENCY = new Set(['Result', 'Charge amount']);

const BUY_OR_SELL = /^(?:market|limit|stop|stop limit) (buy|sell)$/;
const DIVIDEND_ACTION = /^dividend \((.*)\)$/;
const DIVIDEND_KINDS = new Set([
  'dividend',
  'ordinary',
  'dividends paid by us corporations',
  'dividends paid by foreign corporations',
  'bonus',
]);
const CASH_ACTIONS = new Set(['deposit', 'withdrawal', 'currency conversion', 'card debit', 'card credit']);
const INTEREST_ACTIONS = new Map<string, InterestKind>([
  ['interest on cash', 'broker-cash'],
  ['lending interest', 'securities-lending'],
]);
/** The payer of interest: the broker, not a security. No country: the legal entity depends on the user's account. */
const PAYER: Instrument = { symbol: 'TRADING 212', name: 'Trading 212', kind: 'other' };

interface FeeColumn {
  name: string;
  valueIndex: number;
  currencyIndex: number | null; // null: the currency is in the header, `fixedCurrency`
  fixedCurrency: string | null;
}

interface Layout {
  columns: Record<keyof typeof REQUIRED, number>;
  total: { valueIndex: number; currencyIndex: number | null; fixedCurrency: string | null };
  withholding: { valueIndex: number; currencyIndex: number } | null;
  fees: FeeColumn[];
}

/** One data row of a file with the cells the reader needs. Amounts stay text until a row type uses them. */
export interface T212Row {
  file: string;
  line: number;
  action: string;
  time: string; // ISO instant (UTC)
  date: string; // Sofia date
  isin: string;
  ticker: string;
  name: string;
  shares: string;
  price: string;
  priceCurrency: string;
  id: string;
  total: string;
  totalCurrency: string;
  withholding: string;
  withholdingCurrency: string;
  fees: { name: string; amount: string; currency: string }[];
}

export interface T212ParseResult {
  rows: T212Row[];
  issues: Issue[];
  rowCount: number;
}

/** True when the header row has every detection column. */
export function isHistoryHeader(cells: readonly string[]): boolean {
  return DETECTION_COLUMNS.every((c) => cells.includes(c));
}

function headerCurrency(cell: string, base: string): string | null {
  const m = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')} \\(([A-Z]{3})\\)$`).exec(cell);
  return m ? (m[1] as string) : null;
}

function layoutOf(header: readonly string[], line: number, file: string): Layout | Issue {
  const missing: string[] = [];
  const found = findColumns(header, REQUIRED);
  if ('missing' in found) missing.push(...found.missing);

  let total: Layout['total'] | null = null;
  const totalIndex = header.indexOf('Total');
  const totalCurrencyIndex = header.indexOf('Currency (Total)');
  if (totalIndex >= 0 && totalCurrencyIndex >= 0) {
    total = { valueIndex: totalIndex, currencyIndex: totalCurrencyIndex, fixedCurrency: null };
  } else {
    const fixedIndex = header.findIndex((c) => headerCurrency(c, 'Total') !== null);
    if (fixedIndex >= 0) {
      total = {
        valueIndex: fixedIndex,
        currencyIndex: null,
        fixedCurrency: headerCurrency(header[fixedIndex] as string, 'Total'),
      };
    } else {
      missing.push(
        totalIndex >= 0 ? 'Currency (Total)' : 'Total',
        ...(totalIndex >= 0 ? [] : ['Currency (Total)']),
      );
    }
  }

  const fees: FeeColumn[] = [];
  for (const name of FEE_NAMES) {
    const plain = header.indexOf(name);
    const fixed = header.findIndex((c) => headerCurrency(c, name) !== null);
    if (plain >= 0) {
      const currencyIndex = header.indexOf(`Currency (${name})`);
      if (currencyIndex < 0) missing.push(`Currency (${name})`);
      else fees.push({ name, valueIndex: plain, currencyIndex, fixedCurrency: null });
    } else if (fixed >= 0) {
      fees.push({
        name,
        valueIndex: fixed,
        currencyIndex: null,
        fixedCurrency: headerCurrency(header[fixed] as string, name),
      });
    }
  }

  if (missing.length > 0 || !('columns' in found) || total === null) {
    return rowIssue(BROKER, 'header-mismatch', file, line, {
      file,
      missing: missing.join(', '),
      unexpected: '',
    });
  }

  const withholdingIndex = header.indexOf('Withholding tax');
  const withholdingCurrencyIndex = header.indexOf('Currency (Withholding tax)');
  return {
    columns: found.columns,
    total,
    withholding:
      withholdingIndex >= 0 && withholdingCurrencyIndex >= 0
        ? { valueIndex: withholdingIndex, currencyIndex: withholdingCurrencyIndex }
        : null,
    fees,
  };
}

/** True when a header column is one the reader knows (used or deliberately ignored). */
function isKnownColumn(cell: string, layout: Layout): boolean {
  if (cell === '') return false;
  if (Object.values(REQUIRED).some(([name]) => name === cell)) return true;
  if (IGNORED.has(cell)) return true;
  if (['Total', 'Currency (Total)', 'Withholding tax', 'Currency (Withholding tax)'].includes(cell))
    return true;
  for (const base of IGNORED_WITH_CURRENCY) if (headerCurrency(cell, base) !== null) return true;
  if (headerCurrency(cell, 'Total') !== null) return true;
  return layout.fees.some(
    (f) =>
      f.name === cell ||
      `Currency (${f.name})` === cell ||
      (f.fixedCurrency !== null && headerCurrency(cell, f.name) !== null),
  );
}

export function parseHistory(file: DetectedFile): T212ParseResult {
  const issues: Issue[] = [];
  const rows: T212Row[] = [];
  const csv = parseCsv(file.text ?? '');
  const headerRow = csv[0];
  if (!headerRow) return { rows, issues, rowCount: 0 };
  const header = headerRow.cells;
  const layout = layoutOf(header, headerRow.line, file.name);
  if ('severity' in layout) return { rows, issues: [layout], rowCount: 0 };

  const dataRows = csv.slice(1);
  const invalid = (line: number, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file.name, line, { column, value }));
  };

  // Columns this reader does not know: a value in one of them might be a fee or a tax that would be dropped.
  header.forEach((cell, index) => {
    if (isKnownColumn(cell, layout) || cell === '') return;
    const withValue = dataRows.find((r) => (r.cells[index] ?? '') !== '');
    if (withValue) {
      issues.push(
        rowIssue(BROKER, 't212-unknown-column', file.name, withValue.line, { file: file.name, column: cell }),
      );
    }
  });

  let dividendWithoutColumns = false;
  for (const row of dataRows) {
    if (row.cells.length !== header.length) {
      invalid(row.line, 'row', row.cells.join(','));
      continue;
    }
    const at = (index: number): string => row.cells[index] ?? '';
    const c = layout.columns;
    const rawTime = at(c.time);
    const timeMatch = TIME.exec(rawTime);
    let time = '';
    let date = '';
    if (timeMatch) {
      time = `${timeMatch[1]}T${timeMatch[2]}${timeMatch[3] ?? ''}Z`;
      try {
        sofiaDate(timeMatch[1] as string); // the engine's date check: V8 would accept 30 February in a full time
        date = sofiaDate(time);
      } catch {
        time = '';
      }
    }
    if (time === '') {
      invalid(row.line, 'Time', rawTime);
      continue;
    }
    const action = at(c.action);
    if (DIVIDEND_ACTION.test(action.toLowerCase()) && layout.withholding === null)
      dividendWithoutColumns = true;
    rows.push({
      file: file.name,
      line: row.line,
      action,
      time,
      date,
      isin: at(c.isin),
      ticker: at(c.ticker),
      name: at(c.name),
      shares: at(c.shares),
      price: at(c.price),
      priceCurrency: at(c.priceCurrency),
      id: at(c.id),
      total: at(layout.total.valueIndex),
      totalCurrency: layout.total.fixedCurrency ?? at(layout.total.currencyIndex as number),
      withholding: layout.withholding ? at(layout.withholding.valueIndex) : '',
      withholdingCurrency: layout.withholding ? at(layout.withholding.currencyIndex) : '',
      fees: layout.fees
        .map((f) => ({
          name: f.name,
          amount: at(f.valueIndex),
          currency: f.fixedCurrency ?? at(f.currencyIndex as number),
        }))
        .filter((f) => f.amount !== ''),
    });
  }
  if (dividendWithoutColumns) {
    issues.push(
      rowIssue(BROKER, 'header-mismatch', file.name, headerRow.line, {
        file: file.name,
        missing: 'Withholding tax, Currency (Withholding tax)',
        unexpected: '',
      }),
    );
  }
  return { rows, issues, rowCount: dataRows.length };
}

/** A row key for the overlap of exports: the same row in two files counts once. */
export function rowKey(r: T212Row): string {
  return JSON.stringify([r.action, r.time, r.isin, r.shares, r.price, r.total, r.id]);
}

/** 'GBX' and 'GBp' are pence: the amount is divided by 100 and the currency becomes GBP. */
function normalise(amount: Dec, currency: string): Money | null {
  if (currency === 'GBX' || currency === 'GBp') return { amount: amount.div(100).toFixed(), currency: 'GBP' };
  if (!CURRENCY.test(currency)) return null;
  return { amount: amount.toFixed(), currency };
}

interface SplitRow {
  row: T212Row;
  quantity: string;
  isClose: boolean;
}

/** Turns de-duplicated rows into events. Dividends outside the tax year are left out. */
export function historyEvents(rows: T212Row[], taxYear: number): { events: BrokerEvent[]; issues: Issue[] } {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  const splitRows: SplitRow[] = [];

  const invalid = (r: T212Row, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', r.file, r.line, { column, value }));
  };
  const base = (r: T212Row, type: EventType): BrokerEvent => ({
    id: `${BROKER}:${r.file}:${r.line}`,
    source: { broker: BROKER, file: r.file, row: r.line },
    type,
    time: r.time,
  });
  const instrumentOf = (r: T212Row): Instrument | null => {
    if (r.ticker === '') {
      invalid(r, 'Ticker', r.ticker);
      return null;
    }
    if (r.isin !== '' && !ISIN.test(r.isin)) {
      invalid(r, 'ISIN', r.isin);
      return null;
    }
    const instrument: Instrument = { symbol: r.ticker };
    if (r.isin !== '') instrument.isin = r.isin;
    if (r.name !== '') instrument.name = r.name;
    return instrument;
  };
  const positiveShares = (r: T212Row): string | null => {
    const q = parseQuantity(r.shares);
    if (q === null || !new Dec(q).greaterThan(0)) {
      invalid(r, 'No. of shares', r.shares);
      return null;
    }
    return q;
  };
  /** The price per share as a money amount (pence converted), or null after reporting. */
  const priceOf = (r: T212Row): Money | null => {
    if (!AMOUNT.test(r.price) || !new Dec(r.price).greaterThan(0)) {
      invalid(r, 'Price / share', r.price);
      return null;
    }
    const money = normalise(new Dec(r.price), r.priceCurrency);
    if (money === null) {
      invalid(r, 'Currency (Price / share)', r.priceCurrency);
      return null;
    }
    return money;
  };

  for (const r of rows) {
    const action = r.action.toLowerCase();
    const trade = BUY_OR_SELL.exec(action);
    const dividend = DIVIDEND_ACTION.exec(action);
    if (trade) {
      const instrument = instrumentOf(r);
      const quantity = positiveShares(r);
      const price = priceOf(r);
      if (instrument === null || quantity === null || price === null) continue;
      const fees = feesOf(r, issues);
      if (fees === 'invalid') continue;
      const event: BrokerEvent = {
        ...base(r, trade[1] === 'buy' ? 'BUY' : 'SELL'),
        instrument,
        quantity,
        gross: { amount: new Dec(quantity).times(price.amount).toFixed(), currency: price.currency },
      };
      if (fees !== null) event.fees = fees;
      events.push(event);
    } else if (dividend) {
      if (!DIVIDEND_KINDS.has(dividend[1] as string)) {
        issues.push(rowIssue(BROKER, 't212-dividend-not-supported', r.file, r.line, { kind: r.action }));
        continue;
      }
      if (yearOf(r.date) !== taxYear) continue;
      const event = dividendEvent(r, base(r, 'DIVIDEND'), issues, instrumentOf, positiveShares, priceOf);
      if (event) events.push(event);
    } else if (CASH_ACTIONS.has(action)) {
      events.push(base(r, 'CASH'));
    } else if (INTEREST_ACTIONS.has(action)) {
      // Interest before the tax year is not used by the engine; later interest gets its warning there.
      if (yearOf(r.date) < taxYear) continue;
      const event = interestEvent(
        r,
        base(r, 'INTEREST'),
        INTEREST_ACTIONS.get(action) as InterestKind,
        issues,
      );
      if (event) events.push(event);
    } else if (action === 'stock split open' || action === 'stock split close') {
      const quantity = splitQuantity(r);
      if (quantity === null) {
        issues.push(rowIssue(BROKER, 't212-split-unpaired', r.file, r.line, { symbol: r.ticker }));
        continue;
      }
      splitRows.push({ row: r, quantity, isClose: action === 'stock split close' });
    } else {
      issues.push(rowIssue(BROKER, 'unknown-row-type', r.file, r.line, { type: r.action }));
    }
  }

  splitEvents(splitRows, events, issues, instrumentOf, base);
  return { events, issues };
}

/** The share count of a split row in the normal layout or in the one shifted by a column (see the plan). */
function splitQuantity(r: T212Row): string | null {
  if (r.shares !== '') return parseQuantity(r.shares);
  if (SHIFTED_ORDER_ID.test(r.price)) return parseQuantity(r.priceCurrency);
  return null;
}

function splitEvents(
  splitRows: SplitRow[],
  events: BrokerEvent[],
  issues: Issue[],
  instrumentOf: (r: T212Row) => Instrument | null,
  base: (r: T212Row, type: EventType) => BrokerEvent,
): void {
  const byMinute = (rows: SplitRow[], name: (r: T212Row) => string): SplitRow[][] => {
    const groups = new Map<string, SplitRow[]>();
    for (const s of rows) {
      const key = `${name(s.row)}|${s.row.time.slice(0, 16)}`;
      const group = groups.get(key) ?? [];
      group.push(s);
      groups.set(key, group);
    }
    return [...groups.values()];
  };
  const isPair = (group: SplitRow[]): boolean =>
    group.length === 2 && group[0]?.isClose !== group[1]?.isClose;

  const byIsin = byMinute(splitRows, (r) => r.isin || r.ticker);
  // A reverse split can change the ISIN: what found no partner by ISIN is paired by ticker.
  const rest = byIsin.filter((group) => !isPair(group)).flat();
  for (const group of [...byIsin.filter(isPair), ...byMinute(rest, (r) => r.ticker)]) {
    const close = group.find((s) => s.isClose);
    const open = group.find((s) => !s.isClose);
    if (!isPair(group) || !close || !open) {
      for (const s of group) {
        issues.push(
          rowIssue(BROKER, 't212-split-unpaired', s.row.file, s.row.line, { symbol: s.row.ticker }),
        );
      }
      continue;
    }
    // The ISIN of the new shares.
    const instrument = instrumentOf(open.row);
    if (instrument === null) continue;
    if (!new Dec(close.quantity).greaterThan(0) || !new Dec(open.quantity).greaterThan(0)) {
      issues.push(
        rowIssue(BROKER, 't212-split-unpaired', open.row.file, open.row.line, { symbol: open.row.ticker }),
      );
      continue;
    }
    events.push({
      ...base(open.row, 'SPLIT'),
      instrument,
      quantityBefore: close.quantity,
      quantityAfter: open.quantity,
    });
  }
}

/** Sum of the fee columns of a buy or sale in one currency, null when there are none, 'invalid' after reporting. */
function feesOf(r: T212Row, issues: Issue[]): Money | null | 'invalid' {
  const parts: Money[] = [];
  for (const fee of r.fees) {
    if (!AMOUNT.test(fee.amount) || fee.amount.startsWith('-')) {
      issues.push(rowIssue(BROKER, 'invalid-value', r.file, r.line, { column: fee.name, value: fee.amount }));
      return 'invalid';
    }
    if (new Dec(fee.amount).isZero()) continue;
    const money = normalise(new Dec(fee.amount), fee.currency);
    if (money === null) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', r.file, r.line, {
          column: `Currency (${fee.name})`,
          value: fee.currency,
        }),
      );
      return 'invalid';
    }
    parts.push(money);
  }
  if (parts.length === 0) return null;
  const currencies = [...new Set(parts.map((p) => p.currency))];
  if (currencies.length > 1) {
    issues.push(
      rowIssue(BROKER, 't212-mixed-fee-currencies', r.file, r.line, { currencies: currencies.join(', ') }),
    );
    return 'invalid';
  }
  const sum = parts.reduce((acc, p) => acc.plus(p.amount), new Dec(0));
  return { amount: sum.toFixed(), currency: currencies[0] as string };
}

/** Interest as paid: `Total` is the gross (T212 shows no other amount); withholding tax only when the file has it. */
function interestEvent(
  r: T212Row,
  event: BrokerEvent,
  kind: InterestKind,
  issues: Issue[],
): BrokerEvent | null {
  const invalid = (column: string, value: string): null => {
    issues.push(rowIssue(BROKER, 'invalid-value', r.file, r.line, { column, value }));
    return null;
  };
  if (!AMOUNT.test(r.total) || r.total.startsWith('-')) return invalid('Total', r.total);
  const total = new Dec(r.total);
  const gross = normalise(total, r.totalCurrency);
  if (gross === null) return invalid('Currency (Total)', r.totalCurrency);
  let taxWithheld: Money | undefined;
  if (r.withholding !== '') {
    if (!AMOUNT.test(r.withholding) || r.withholding.startsWith('-')) {
      return invalid('Withholding tax', r.withholding);
    }
    const tax = new Dec(r.withholding);
    if (!tax.isZero()) {
      const normalised = normalise(tax, r.withholdingCurrency);
      if (normalised === null) return invalid('Currency (Withholding tax)', r.withholdingCurrency);
      if (normalised.currency !== gross.currency) {
        return invalid('Currency (Withholding tax)', r.withholdingCurrency);
      }
      taxWithheld = normalised;
    }
  }
  // Exactly zero is nothing to declare.
  if (total.isZero()) return taxWithheld ? invalid('Total', r.total) : null;
  const result: BrokerEvent = { ...event, instrument: PAYER, gross, interestKind: kind };
  if (taxWithheld) result.taxWithheld = taxWithheld;
  return result;
}

function dividendEvent(
  r: T212Row,
  event: BrokerEvent,
  issues: Issue[],
  instrumentOf: (r: T212Row) => Instrument | null,
  positiveShares: (r: T212Row) => string | null,
  priceOf: (r: T212Row) => Money | null,
): BrokerEvent | null {
  const instrument = instrumentOf(r);
  const quantity = positiveShares(r);
  const price = priceOf(r);
  if (instrument === null || quantity === null || price === null) return null;
  const gross = round2(new Dec(quantity).times(price.amount));

  let tax: Money = { amount: '0', currency: price.currency };
  if (r.withholding !== '') {
    if (!AMOUNT.test(r.withholding) || r.withholding.startsWith('-')) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', r.file, r.line, {
          column: 'Withholding tax',
          value: r.withholding,
        }),
      );
      return null;
    }
    const normalised = normalise(new Dec(r.withholding), r.withholdingCurrency);
    if (normalised === null) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', r.file, r.line, {
          column: 'Currency (Withholding tax)',
          value: r.withholdingCurrency,
        }),
      );
      return null;
    }
    tax = normalised;
    if (!new Dec(tax.amount).isZero() && tax.currency !== price.currency) {
      issues.push(rowIssue(BROKER, 't212-dividend-tax-currency', r.file, r.line, { symbol: r.ticker }));
      return null;
    }
    if (new Dec(tax.amount).isZero()) tax = { amount: '0', currency: price.currency };
  }

  // The total paid, in the currency of the price, must be what gross and tax say: it catches a wrong reading of the
  // price column (per share or already a total).
  const totalCurrency = r.totalCurrency === 'GBX' || r.totalCurrency === 'GBp' ? 'GBP' : r.totalCurrency;
  if (totalCurrency === price.currency) {
    if (!AMOUNT.test(r.total)) {
      issues.push(rowIssue(BROKER, 'invalid-value', r.file, r.line, { column: 'Total', value: r.total }));
      return null;
    }
    const expected = gross.minus(tax.amount);
    if (expected.minus(r.total).abs().greaterThan('0.02')) {
      issues.push(
        rowIssue(BROKER, 't212-dividend-mismatch', r.file, r.line, {
          symbol: r.ticker,
          gross: fmt2(gross),
          tax: tax.amount,
          total: r.total,
        }),
      );
      return null;
    }
  }

  return {
    ...event,
    instrument,
    quantity,
    gross: { amount: fmt2(gross), currency: price.currency },
    taxWithheld: tax,
  };
}
