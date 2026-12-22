import { Dec } from '../../core/decimal';
import type { BrokerEvent, Instrument, InstrumentKind, InterestKind } from '../../core/events';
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
  const splits: { line: number; event: BrokerEvent; move: PositionMove; key: string; sign: number }[] = [];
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
    const quantity = parseNumber(r.cells['Quantity'] ?? '');
    splits.push({
      line: r.line,
      event: {
        id: `${BROKER}:${file}:${r.line}`,
        source: { broker: BROKER, file, row: r.line },
        type: 'SPLIT',
        time: when.iso,
        instrument: instrumentOf(symbol, lookup),
        splitRatio: ratio,
      },
      move: { symbol, wallDate: when.date, wallTime: when.time, line: r.line, ratio },
      key: JSON.stringify([symbol, when.iso, ratio.from, ratio.to]),
      sign: quantity === null ? 0 : new Dec(quantity).comparedTo(0),
    });
  }
  // A split that changes the ISIN is two rows, the old shares out and the new ones in: it is one split.
  const halves = new Set<number>();
  for (const s of splits) {
    const same = splits.filter((other) => other.key === s.key);
    const [a, b] = same;
    if (same.length === 2 && a && b && a.sign * b.sign === -1 && s.sign < 0) halves.add(s.line);
  }
  for (const s of splits) {
    if (halves.has(s.line)) continue;
    events.push(s.event);
    moves.push(s.move);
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

const CREDIT_INTEREST = /credit interest/i;
const LENDING_INTEREST = /syep|securities lent/i;
/** The payer of interest: the broker, not a security. No country: the legal entity depends on the user's account. */
const PAYER: Instrument = { symbol: 'INTERACTIVE BROKERS', name: 'Interactive Brokers', kind: 'other' };

/** A Withholding Tax row about interest (for example "Withholding @ 20% on Credit Interest for Mar-2026"). */
export function isInterestTaxRow(r: SectionRow): boolean {
  return CREDIT_INTEREST.test(r.cells['Description'] ?? '');
}

interface InterestGroup {
  currency: string;
  date: string;
  kind: InterestKind;
  sum: Dec;
  first: SectionRow;
}

/**
 * Interest section: credit interest and securities-lending income are INTEREST (summed per currency, date and kind;
 * one event per group, source = first row), debit interest is a FEE. `taxRows` are the withholding rows about credit
 * interest; their sum per currency and date is attached to the broker-cash interest of the same currency and date.
 */
export function readInterest(file: string, rows: SectionRow[], taxRows: SectionRow[] = []): Output {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  const groups = new Map<string, InterestGroup>();
  const invalidAmount = (r: SectionRow, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file, r.line, { column: 'Amount', value }));
  };
  for (const r of rows) {
    if (r.cells['Description'] === undefined) {
      issues.push(
        rowIssue(BROKER, 'header-mismatch', file, r.headerLine, {
          file,
          missing: 'Description',
          unexpected: '',
        }),
      );
      break;
    }
    const c = cashRow(file, r, 'Date', issues);
    if (c === null) continue;
    const description = r.cells['Description'] as string;
    const base = {
      id: `${BROKER}:${file}:${r.line}`,
      source: { broker: BROKER, file, row: r.line },
      time: c.date,
    };
    const lending = LENDING_INTEREST.test(description);
    if (c.amount.isNegative()) {
      if (lending || CREDIT_INTEREST.test(description)) {
        invalidAmount(r, c.amount.toFixed());
        continue;
      }
      events.push({ ...base, type: 'FEE', fees: { amount: c.amount.abs().toFixed(), currency: c.currency } });
      continue;
    }
    if (c.amount.isZero()) continue;
    const kind: InterestKind = lending ? 'securities-lending' : 'broker-cash';
    const key = JSON.stringify([c.currency, c.date, kind]);
    const group = groups.get(key);
    if (group) group.sum = group.sum.plus(c.amount);
    else groups.set(key, { currency: c.currency, date: c.date, kind, sum: c.amount, first: r });
  }

  // Tax withheld on credit interest, summed per currency and date (IBKR repostings net out).
  const taxGroups = new Map<string, { currency: string; date: string; sum: Dec; first: SectionRow }>();
  for (const r of taxRows) {
    const c = cashRow(file, r, 'Date', issues);
    if (c === null) continue;
    const key = JSON.stringify([c.currency, c.date]);
    const group = taxGroups.get(key);
    if (group) group.sum = group.sum.plus(c.amount);
    else taxGroups.set(key, { currency: c.currency, date: c.date, sum: c.amount, first: r });
  }
  const matched = new Set<string>();
  for (const g of groups.values()) {
    const event: BrokerEvent = {
      id: `${BROKER}:${file}:${g.first.line}`,
      source: { broker: BROKER, file, row: g.first.line },
      type: 'INTEREST',
      time: g.date,
      instrument: PAYER,
      gross: { amount: g.sum.toFixed(), currency: g.currency },
      interestKind: g.kind,
    };
    const taxKey = JSON.stringify([g.currency, g.date]);
    const tax = g.kind === 'broker-cash' ? taxGroups.get(taxKey) : undefined;
    if (tax) {
      matched.add(taxKey);
      if (tax.sum.greaterThan(0)) {
        invalidAmount(tax.first, tax.sum.toFixed());
        continue;
      }
      if (!tax.sum.isZero())
        event.taxWithheld = { amount: tax.sum.negated().toFixed(), currency: g.currency };
    }
    events.push(event);
  }
  for (const [key, g] of taxGroups) {
    if (matched.has(key) || g.sum.isZero()) continue;
    issues.push(
      rowIssue(BROKER, 'ibkr-interest-tax-unmatched', file, g.first.line, {
        date: g.date,
        currency: g.currency,
        amount: g.sum.toFixed(),
      }),
    );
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
