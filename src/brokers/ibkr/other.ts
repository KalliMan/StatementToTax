import { Dec } from '../../core/decimal';
import type { BrokerEvent, InstrumentKind } from '../../core/events';
import type { Issue } from '../../core/issues';
import { rowIssue } from '../shared/issues';
import { BROKER, parseIsoDate, parseNumber } from './sections';
import type { SectionRow } from './sections';
import { instrumentOf, statementInstant } from './trades';
import type { InstrumentInfo, InstrumentLookup, PositionMove } from './trades';

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const SPLIT = /^(.+?)\s*\(([A-Z0-9]{12})\)\s+Split\s+(\d+)\s+for\s+(\d+)\b/i;

function kindOf(type: string): InstrumentKind | undefined {
  if (type === 'ETF') return 'etf';
  if (['COMMON', 'ADR', 'REIT', 'PREFERRED'].includes(type)) return 'share';
  return undefined;
}

/** Symbol → ISIN, name and kind from the Financial Instrument Information of one statement (stocks only). */
export function readInstrumentInfo(rows: SectionRow[]): InstrumentLookup {
  const lookup: InstrumentLookup = new Map();
  for (const r of rows) {
    if (r.cells['Asset Category'] !== 'Stocks') continue;
    const symbol = r.cells['Symbol'] ?? '';
    if (symbol === '') continue;
    const info: InstrumentInfo = {};
    const isin = r.cells['Security ID'] ?? '';
    if (ISIN.test(isin)) info.isin = isin;
    const name = r.cells['Description'] ?? '';
    if (name !== '') info.name = name;
    const kind = kindOf(r.cells['Type'] ?? '');
    if (kind !== undefined) info.kind = kind;
    lookup.set(symbol, info);
  }
  return lookup;
}

interface Output {
  events: BrokerEvent[];
  issues: Issue[];
}

/** Corporate Actions: only stock splits are understood; anything else stops the run. */
export function readCorporateActions(
  file: string,
  rows: SectionRow[],
  lookup: InstrumentLookup,
): Output & { moves: PositionMove[] } {
  const events: BrokerEvent[] = [];
  const moves: PositionMove[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const description = r.cells['Description'] ?? '';
    const category = r.cells['Asset Category'] ?? '';
    const match = SPLIT.exec(description);
    if (category !== 'Stocks') {
      issues.push(rowIssue(BROKER, 'ibkr-asset-not-supported', file, r.line, { category }));
      continue;
    }
    if (match === null) {
      issues.push(rowIssue(BROKER, 'ibkr-corporate-action', file, r.line, { description }));
      continue;
    }
    const when = statementInstant(r.cells['Date/Time'] ?? '');
    if (when === null) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file, r.line, {
          column: 'Date/Time',
          value: r.cells['Date/Time'] ?? '',
        }),
      );
      continue;
    }
    const symbol = match[1] as string;
    const ratio = { from: match[4] as string, to: match[3] as string };
    if (new Dec(ratio.from).isZero() || new Dec(ratio.to).isZero()) {
      issues.push(rowIssue(BROKER, 'ibkr-corporate-action', file, r.line, { description }));
      continue;
    }
    events.push({
      id: `${BROKER}:${file}:${r.line}`,
      source: { broker: BROKER, file, row: r.line },
      type: 'SPLIT',
      time: when.iso,
      instrument: instrumentOf(symbol, lookup),
      splitRatio: ratio,
    });
    moves.push({ symbol, wallDate: when.date, wallTime: when.time, line: r.line, ratio });
  }
  return { events, issues, moves };
}

function cashRow(
  file: string,
  r: SectionRow,
  dateColumn: string,
  issues: Issue[],
): { date: string; currency: string; amount: Dec } | null {
  const date = parseIsoDate(r.cells[dateColumn] ?? '');
  const amount = parseNumber(r.cells['Amount'] ?? '');
  const currency = r.cells['Currency'] ?? '';
  if (
    r.cells[dateColumn] === undefined ||
    r.cells['Amount'] === undefined ||
    r.cells['Currency'] === undefined
  ) {
    const missing = [dateColumn, 'Amount', 'Currency'].filter((c) => r.cells[c] === undefined);
    issues.push(
      rowIssue(BROKER, 'header-mismatch', file, r.headerLine, {
        file,
        missing: missing.join(', '),
        unexpected: '',
      }),
    );
    return null;
  }
  const bad = (column: string, value: string): null => {
    issues.push(rowIssue(BROKER, 'invalid-value', file, r.line, { column, value }));
    return null;
  };
  if (date === null) return bad(dateColumn, r.cells[dateColumn] ?? '');
  if (amount === null) return bad('Amount', r.cells['Amount'] ?? '');
  if (!/^[A-Z]{3}$/.test(currency)) return bad('Currency', currency);
  return { date, currency, amount: new Dec(amount) };
}

/** Interest: credit interest is INTEREST (the engine stops on it in the tax year), debit interest is a FEE. */
export function readInterest(file: string, rows: SectionRow[]): Output {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const c = cashRow(file, r, 'Date', issues);
    if (c === null) continue;
    const base = {
      id: `${BROKER}:${file}:${r.line}`,
      source: { broker: BROKER, file, row: r.line },
      time: c.date,
    };
    if (c.amount.isNegative()) {
      events.push({ ...base, type: 'FEE', fees: { amount: c.amount.abs().toFixed(), currency: c.currency } });
    } else {
      events.push({ ...base, type: 'INTEREST', net: { amount: c.amount.toFixed(), currency: c.currency } });
    }
  }
  return { events, issues };
}

/** Deposits & Withdrawals: cash only, no tax effect. */
export function readDeposits(file: string, rows: SectionRow[]): Output {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const c = cashRow(file, r, 'Settle Date', issues);
    if (c === null) continue;
    events.push({
      id: `${BROKER}:${file}:${r.line}`,
      source: { broker: BROKER, file, row: r.line },
      type: 'CASH',
      time: c.date,
      net: { amount: c.amount.toFixed(), currency: c.currency },
    });
  }
  return { events, issues };
}

/** Fees: a charge is a FEE (no tax effect); a refund is cash. */
export function readFees(file: string, rows: SectionRow[]): Output {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  for (const r of rows) {
    const c = cashRow(file, r, 'Date', issues);
    if (c === null) continue;
    const base = {
      id: `${BROKER}:${file}:${r.line}`,
      source: { broker: BROKER, file, row: r.line },
      time: c.date,
    };
    if (c.amount.isNegative()) {
      events.push({ ...base, type: 'FEE', fees: { amount: c.amount.abs().toFixed(), currency: c.currency } });
    } else {
      events.push({ ...base, type: 'CASH', net: { amount: c.amount.toFixed(), currency: c.currency } });
    }
  }
  return { events, issues };
}

/** The Summary rows of Open Positions for stocks: symbol → quantity at the end of the statement. */
export function readOpenPositions(file: string, rows: SectionRow[], issues: Issue[]): Map<string, Dec> {
  const positions = new Map<string, Dec>();
  for (const r of rows) {
    if (r.cells['DataDiscriminator'] !== 'Summary' || r.cells['Asset Category'] !== 'Stocks') continue;
    const symbol = r.cells['Symbol'];
    const quantity = parseNumber(r.cells['Quantity'] ?? '');
    if (symbol === undefined || symbol === '' || quantity === null) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file, r.line, {
          column: symbol === undefined || symbol === '' ? 'Symbol' : 'Quantity',
          value: symbol === undefined || symbol === '' ? '' : (r.cells['Quantity'] ?? ''),
        }),
      );
      continue;
    }
    positions.set(symbol, (positions.get(symbol) ?? new Dec(0)).plus(quantity));
  }
  return positions;
}
