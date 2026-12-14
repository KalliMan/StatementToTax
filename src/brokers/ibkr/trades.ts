import { Dec } from '../../core/decimal';
import { zonedTimeToIso } from '../../core/dates';
import type { BrokerEvent, Instrument, InstrumentKind } from '../../core/events';
import type { Issue } from '../../core/issues';
import { rowIssue } from '../shared/issues';
import { BROKER, parseNumber } from './sections';
import type { SectionRow } from './sections';

export const STATEMENT_ZONE = 'America/New_York';

export interface InstrumentInfo {
  isin?: string;
  name?: string;
  kind?: InstrumentKind;
}

/** What Financial Instrument Information says about a stock symbol. */
export type InstrumentLookup = Map<string, InstrumentInfo>;

/** A change of the quantity held, in the statement's own calendar (US Eastern), for the Open Positions check. */
export interface PositionMove {
  symbol: string;
  wallDate: string; // YYYY-MM-DD as written in the statement
  wallTime: string; // HH:MM:SS
  line: number;
  delta?: Dec; // BUY positive, SELL negative
  ratio?: { from: string; to: string }; // SPLIT
}

export interface TradesResult {
  events: BrokerEvent[];
  moves: PositionMove[];
  issues: Issue[];
}

const STOCK_COLUMNS = [
  'Currency',
  'Symbol',
  'Date/Time',
  'Quantity',
  'T. Price',
  'Proceeds',
  'Comm/Fee',
  'Code',
];
const ACCEPTED_CODES = new Set(['O', 'C', 'P', 'R', 'FP', 'FPA', 'IA', 'MEx']);
const CURRENCY = /^[A-Z]{3}$/;

/** '2026-03-04, 09:30:00' or '2026-03-04 09:30:00' → parts, or null. */
export function splitDateTime(text: string): { date: string; time: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})(?:,\s*|\s+)(\d{2}:\d{2}:\d{2})$/.exec(text);
  return m ? { date: m[1] as string, time: m[2] as string } : null;
}

/** The ISO instant of a statement date and time, or null when the text is not one or the time does not exist. */
export function statementInstant(text: string): { iso: string; date: string; time: string } | null {
  const parts = splitDateTime(text);
  if (!parts) return null;
  try {
    return { iso: zonedTimeToIso(parts.date, parts.time, STATEMENT_ZONE), ...parts };
  } catch {
    return null;
  }
}

export function instrumentOf(symbol: string, lookup: InstrumentLookup): Instrument {
  const info = lookup.get(symbol);
  const instrument: Instrument = { symbol };
  if (info?.isin !== undefined) instrument.isin = info.isin;
  if (info?.name !== undefined) instrument.name = info.name;
  if (info?.kind !== undefined) instrument.kind = info.kind;
  return instrument;
}

/** Reads the Trades section. `Order` rows are used; `Trade` rows only when the section has no `Order` row. */
export function readTrades(file: string, rows: SectionRow[], lookup: InstrumentLookup): TradesResult {
  const events: BrokerEvent[] = [];
  const moves: PositionMove[] = [];
  const issues: Issue[] = [];
  const invalid = (r: SectionRow, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file, r.line, { column, value }));
  };

  const hasOrders = rows.some((r) => r.cells['DataDiscriminator'] === 'Order');
  const used = hasOrders ? 'Order' : 'Trade';
  const reportedHeaders = new Set<number>();

  for (const r of rows) {
    const discriminator = r.cells['DataDiscriminator'];
    const category = r.cells['Asset Category'];
    if (discriminator === undefined || category === undefined) {
      if (!reportedHeaders.has(r.headerLine)) {
        reportedHeaders.add(r.headerLine);
        const missing = ['DataDiscriminator', 'Asset Category'].filter((c) => r.cells[c] === undefined);
        issues.push(
          rowIssue(BROKER, 'header-mismatch', file, r.headerLine, {
            file,
            missing: missing.join(', '),
            unexpected: '',
          }),
        );
      }
      continue;
    }
    if (discriminator === 'ClosedLot') continue; // IBKR's own lot matching is never used
    if (discriminator !== 'Order' && discriminator !== 'Trade') {
      invalid(r, 'DataDiscriminator', discriminator);
      continue;
    }
    if (discriminator !== used) continue;

    const isForex = category === 'Forex';
    if (category !== 'Stocks' && !isForex) {
      issues.push(rowIssue(BROKER, 'ibkr-asset-not-supported', file, r.line, { category }));
      continue;
    }
    const required = isForex ? ['Date/Time'] : STOCK_COLUMNS;
    const missing = required.filter((c) => r.cells[c] === undefined);
    if (missing.length > 0) {
      if (!reportedHeaders.has(r.headerLine)) {
        reportedHeaders.add(r.headerLine);
        issues.push(
          rowIssue(BROKER, 'header-mismatch', file, r.headerLine, {
            file,
            missing: missing.join(', '),
            unexpected: '',
          }),
        );
      }
      continue;
    }
    const cell = (name: string): string => r.cells[name] ?? '';

    const when = statementInstant(cell('Date/Time'));
    if (when === null) {
      invalid(r, 'Date/Time', cell('Date/Time'));
      continue;
    }
    const id = `${BROKER}:${file}:${r.line}`;
    const source = { broker: BROKER, file, row: r.line };
    if (isForex) {
      // A currency exchange inside the account: no tax effect, broker rates are never used.
      events.push({ id, source, type: 'CASH', time: when.iso });
      continue;
    }

    const currency = cell('Currency');
    const symbol = cell('Symbol');
    const quantityText = parseNumber(cell('Quantity'));
    const proceedsText = parseNumber(cell('Proceeds'));
    const feeText = parseNumber(cell('Comm/Fee'));
    let ok = true;
    if (!CURRENCY.test(currency)) {
      invalid(r, 'Currency', currency);
      ok = false;
    }
    if (symbol === '') {
      invalid(r, 'Symbol', symbol);
      ok = false;
    }
    if (quantityText === null || new Dec(quantityText).isZero()) {
      invalid(r, 'Quantity', cell('Quantity'));
      ok = false;
    }
    if (proceedsText === null || new Dec(proceedsText).isZero()) {
      invalid(r, 'Proceeds', cell('Proceeds'));
      ok = false;
    }
    if (feeText === null) {
      invalid(r, 'Comm/Fee', cell('Comm/Fee'));
      ok = false;
    }
    for (const code of cell('Code')
      .split(';')
      .map((c) => c.trim())
      .filter((c) => c !== '')) {
      if (!ACCEPTED_CODES.has(code)) {
        issues.push(rowIssue(BROKER, 'ibkr-trade-code', file, r.line, { code }));
        ok = false;
      }
    }
    if (!ok || quantityText === null || proceedsText === null || feeText === null) continue;

    const quantity = new Dec(quantityText);
    const fee = new Dec(feeText).abs();
    const event: BrokerEvent = {
      id,
      source,
      type: quantity.greaterThan(0) ? 'BUY' : 'SELL',
      time: when.iso,
      instrument: instrumentOf(symbol, lookup),
      quantity: quantity.abs().toFixed(),
      gross: { amount: new Dec(proceedsText).abs().toFixed(), currency },
    };
    if (!fee.isZero()) event.fees = { amount: fee.toFixed(), currency };
    events.push(event);
    moves.push({ symbol, wallDate: when.date, wallTime: when.time, line: r.line, delta: quantity });
  }
  return { events, moves, issues };
}
