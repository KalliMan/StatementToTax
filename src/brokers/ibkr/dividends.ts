import { Dec } from '../../core/decimal';
import { yearOf } from '../../core/dates';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import { rowIssue } from '../shared/issues';
import { BROKER, parseIsoDate, parseNumber } from './sections';
import type { SectionRow } from './sections';
import { instrumentOf } from './trades';
import type { InstrumentLookup } from './trades';

const DESCRIPTION = /^(.+?)\s*\(([A-Z]{2}[A-Z0-9]{9}\d)\)\s*(.*)$/;

interface Parsed {
  row: SectionRow;
  symbol: string;
  isin: string;
  rest: string;
  description: string;
  currency: string;
  date: string;
  amount: Dec;
}

interface Group {
  key: string;
  symbol: string;
  isin: string;
  currency: string;
  date: string;
  sum: Dec;
  first: SectionRow;
}

export function groupKey(isin: string, currency: string, date: string): string {
  return JSON.stringify([isin, currency, date]);
}

function parseRows(file: string, rows: SectionRow[], issues: Issue[]): Parsed[] {
  const parsed: Parsed[] = [];
  const invalid = (r: SectionRow, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file, r.line, { column, value }));
  };
  let reportedHeader = false;
  for (const r of rows) {
    // The withholding section's Code column is not used, so it is not required (some statements leave it out).
    const required = ['Currency', 'Date', 'Description', 'Amount'];
    const missing = required.filter((c) => r.cells[c] === undefined);
    if (missing.length > 0) {
      if (!reportedHeader) {
        reportedHeader = true;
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
    const currency = r.cells['Currency'] as string;
    const date = parseIsoDate(r.cells['Date'] as string);
    const amountText = parseNumber(r.cells['Amount'] as string);
    const description = r.cells['Description'] as string;
    const match = DESCRIPTION.exec(description);
    let ok = true;
    if (!/^[A-Z]{3}$/.test(currency)) {
      invalid(r, 'Currency', currency);
      ok = false;
    }
    if (date === null) {
      invalid(r, 'Date', r.cells['Date'] as string);
      ok = false;
    }
    if (amountText === null) {
      invalid(r, 'Amount', r.cells['Amount'] as string);
      ok = false;
    }
    if (match === null) {
      invalid(r, 'Description', description);
      ok = false;
    }
    if (!ok || date === null || amountText === null || match === null) continue;
    parsed.push({
      row: r,
      symbol: match[1] as string,
      isin: match[2] as string,
      rest: match[3] as string,
      description,
      currency,
      date,
      amount: new Dec(amountText),
    });
  }
  return parsed;
}

function group(items: Parsed[]): Map<string, Group> {
  const groups = new Map<string, Group>();
  for (const p of items) {
    const key = groupKey(p.isin, p.currency, p.date);
    const existing = groups.get(key);
    if (existing) existing.sum = existing.sum.plus(p.amount);
    else
      groups.set(key, {
        key,
        symbol: p.symbol,
        isin: p.isin,
        currency: p.currency,
        date: p.date,
        sum: p.amount,
        first: p.row,
      });
  }
  return groups;
}

/**
 * Dividends and the tax withheld on them. Amounts are summed per (ISIN, currency, date), which nets IBKR's
 * reversal-and-repost pairs. One DIVIDEND event per group of the tax year.
 */
export function readDividends(
  file: string,
  dividendRows: SectionRow[],
  taxRows: SectionRow[],
  taxYear: number,
  lookup: InstrumentLookup,
): { events: BrokerEvent[]; issues: Issue[] } {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];

  const dividends = parseRows(file, dividendRows, issues);
  const taxes = parseRows(file, taxRows, issues);

  const accepted: Parsed[] = [];
  for (const p of dividends) {
    if (yearOf(p.date) !== taxYear) continue;
    const rest = p.rest.toLowerCase();
    if (!rest.includes('cash dividend') || rest.includes('lieu') || rest.includes('return of capital')) {
      issues.push(
        rowIssue(BROKER, 'ibkr-dividend-not-supported', file, p.row.line, { description: p.description }),
      );
      continue;
    }
    accepted.push(p);
  }
  const dividendGroups = group(accepted);
  const taxGroups = group(taxes.filter((p) => yearOf(p.date) === taxYear));

  for (const g of dividendGroups.values()) {
    if (g.sum.isZero()) {
      // A reversal pair nets to nothing; tax that does not net to nothing with it would be lost.
      const left = taxGroups.get(g.key);
      if (left && !left.sum.isZero()) {
        issues.push(
          rowIssue(BROKER, 'ibkr-tax-unmatched', file, left.first.line, {
            symbol: left.symbol,
            date: left.date,
            amount: left.sum.toFixed(),
          }),
        );
      }
      continue;
    }
    if (g.sum.isNegative()) {
      issues.push(
        rowIssue(BROKER, 'ibkr-dividend-negative', file, g.first.line, {
          symbol: g.symbol,
          amount: g.sum.toFixed(),
        }),
      );
      continue;
    }
    const taxSum = taxGroups.get(g.key)?.sum ?? new Dec(0);
    if (taxSum.greaterThan(0)) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file, taxGroups.get(g.key)?.first.line ?? g.first.line, {
          column: 'Amount',
          value: taxSum.toFixed(),
        }),
      );
      continue;
    }
    events.push({
      id: `${BROKER}:${file}:${g.first.line}`,
      source: { broker: BROKER, file, row: g.first.line },
      type: 'DIVIDEND',
      time: g.date,
      instrument: { ...instrumentOf(g.symbol, lookup), isin: g.isin },
      gross: { amount: g.sum.toFixed(), currency: g.currency },
      taxWithheld: { amount: taxSum.negated().toFixed(), currency: g.currency },
    });
  }
  for (const g of taxGroups.values()) {
    if (dividendGroups.has(g.key) || g.sum.isZero()) continue;
    issues.push(
      rowIssue(BROKER, 'ibkr-tax-unmatched', file, g.first.line, {
        symbol: g.symbol,
        date: g.date,
        amount: g.sum.toFixed(),
      }),
    );
  }
  return { events, issues };
}
