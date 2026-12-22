import { sofiaDate, yearOf } from '../../core/dates';
import { Dec, dec, fmt2, round2 } from '../../core/decimal';
import type { BrokerEvent, EventType, Money } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { OpenQuestionUse } from '../../core/openQuestionUse';
import { parseAmount, parseQuantity } from '../shared/amounts';
import { parseCsv } from '../shared/csv';
import type { CsvRow } from '../shared/csv';
import { fileIssue, headerMismatch, rowIssue } from '../shared/issues';
import type { DetectedFile } from '../types';
import type { PnlIncomeRow } from './pnlStatement';

const BROKER = 'revolut';

export const ACCOUNT_COLUMNS = [
  'Date',
  'Ticker',
  'Type',
  'Quantity',
  'Price per share',
  'Total Amount',
  'Currency',
  'FX Rate',
] as const;

/** A header that has at least this many of the expected columns is treated as an (edited or changed) account statement. */
const MIN_MATCHING_COLUMNS = 5;

const TRANSFER_TYPES = new Set([
  'TRANSFER FROM REVOLUT TRADING LTD TO REVOLUT SECURITIES EUROPE UAB',
  'TRANSFER FROM REVOLUT BANK UAB TO REVOLUT SECURITIES EUROPE UAB',
]);

const SPLIT_SAME_DAY = 'split-same-day';

/** Revolut's automatic currency exchange inside the account, e.g. EUR → USD to pay for a US share. */
const EXCHANGE_TYPE = /^EXCHANGED TO [A-Z]{3}$/;

export function looksLikeAccountStatement(rows: CsvRow[]): boolean {
  const header = rows[0];
  if (!header) return false;
  return ACCOUNT_COLUMNS.filter((c) => header.cells.includes(c)).length >= MIN_MATCHING_COLUMNS;
}

export interface PnlInput {
  present: boolean; // at least one P&L file was uploaded
  incomeRows: PnlIncomeRow[];
}

export interface AccountStatementResult {
  events: BrokerEvent[];
  issues: Issue[];
  openQuestionUses: OpenQuestionUse[];
  rowCount: number;
}

interface StatementRow {
  line: number;
  time: string;
  instant: number;
  date: string; // Sofia date
  utcDate: string;
  ticker: string;
  type: string;
  currency: string;
  quantityText: string;
  totalText: string;
}

interface Correction {
  row: StatementRow;
  amount: string;
  used: boolean;
}

function moneyOf(amount: string, currency: string): Money {
  return { amount, currency };
}

/** Reads the account statement; `pnl` supplies the gross amount and tax of dividends. */
export function readAccountStatement(
  file: DetectedFile,
  taxYear: number,
  pnl: PnlInput,
  startDate?: string,
): AccountStatementResult {
  const issues: Issue[] = [];
  const rows = parseCsv(file.text ?? '');
  const headerRow = rows[0];
  if (!headerRow) return { events: [], issues, openQuestionUses: [], rowCount: 0 };
  const mismatch = headerMismatch(BROKER, file.name, headerRow.line, headerRow.cells, ACCOUNT_COLUMNS);
  if (mismatch) return { events: [], issues: [mismatch], openQuestionUses: [], rowCount: 0 };

  const header = headerRow.cells;
  const dataRows = rows.slice(1);
  const invalid = (line: number, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file.name, line, { column, value }));
  };

  // Stage 1: the columns every row must have.
  const parsed: StatementRow[] = [];
  for (const row of dataRows) {
    if (row.cells.length !== header.length) {
      invalid(row.line, 'row', row.cells.join(','));
      continue;
    }
    const cell = (name: string): string => row.cells[header.indexOf(name)] ?? '';
    const time = cell('Date');
    let date: string;
    let instant: number;
    try {
      date = sofiaDate(time);
      instant = new Date(time).getTime();
    } catch {
      invalid(row.line, 'Date', time);
      continue;
    }
    const currency = cell('Currency');
    if (!/^[A-Z]{3}$/.test(currency)) {
      invalid(row.line, 'Currency', currency);
      continue;
    }
    parsed.push({
      line: row.line,
      time,
      instant,
      date,
      utcDate: new Date(instant).toISOString().slice(0, 10),
      ticker: cell('Ticker'),
      type: cell('Type'),
      currency,
      quantityText: cell('Quantity'),
      totalText: cell('Total Amount'),
    });
  }

  // Stage 2: time order (stable on the line number), so that running quantities and splits do not depend on file order.
  parsed.sort((a, b) => a.instant - b.instant || a.line - b.line);

  // A statement for the whole period starts with the first top-up: cash is needed before anything can be bought.
  // Revolut sometimes stamps the first buy a few seconds before the top-up that paid for it, so a top-up on the
  // first day counts. Otherwise earlier history may be missing. A start date means the user cut it on purpose.
  const first = parsed[0];
  const topUpOnFirstDay =
    first !== undefined && parsed.some((r) => r.date === first.date && r.type === 'CASH TOP-UP');
  if (first !== undefined && !topUpOnFirstDay && startDate === undefined) {
    issues.push({
      severity: 'warning',
      code: 'revolut-statement-may-be-partial',
      source: { broker: BROKER, file: file.name, row: first.line },
      params: { date: first.date },
    });
  }

  const rowsPerTickerDay = new Map<string, number>();
  for (const r of parsed) {
    const key = `${r.ticker.toUpperCase()}|${r.date}`;
    rowsPerTickerDay.set(key, (rowsPerTickerDay.get(key) ?? 0) + 1);
  }

  const events: BrokerEvent[] = [];
  const derivedDividendIds: string[] = [];
  const running = new Map<string, Dec>(); // Revolut-only quantity per ticker, for splits
  const corrections = new Map<string, Correction[]>();
  let pnlMissingReported = false;

  const quantityOf = (r: StatementRow): string | null => {
    const q = parseQuantity(r.quantityText);
    if (q === null || !dec(q).greaterThan(0)) {
      invalid(r.line, 'Quantity', r.quantityText);
      return null;
    }
    return q;
  };
  const amountOf = (r: StatementRow, allowNegative: boolean): string | null => {
    const a = parseAmount(r.totalText, r.currency);
    if (a === null || (!allowNegative && a.startsWith('-'))) {
      invalid(r.line, 'Total Amount', r.totalText);
      return null;
    }
    return a;
  };
  const tickerOf = (r: StatementRow): string | null => {
    if (r.ticker === '') {
      invalid(r.line, 'Ticker', r.ticker);
      return null;
    }
    return r.ticker;
  };
  const base = (r: StatementRow, type: EventType): BrokerEvent => ({
    id: `${BROKER}:${file.name}:${r.line}`,
    source: { broker: BROKER, file: file.name, row: r.line },
    type,
    time: r.time,
  });

  for (const r of parsed) {
    switch (r.type) {
      case 'BUY - MARKET':
      case 'BUY - LIMIT':
      case 'SELL - MARKET':
      case 'SELL - LIMIT': {
        const ticker = tickerOf(r);
        const quantity = quantityOf(r);
        const amount = amountOf(r, false);
        if (ticker === null || quantity === null || amount === null) break;
        const isBuy = r.type.startsWith('BUY');
        const key = ticker.toUpperCase();
        const before = running.get(key) ?? new Dec(0);
        running.set(key, isBuy ? before.plus(quantity) : before.minus(quantity));
        events.push({
          ...base(r, isBuy ? 'BUY' : 'SELL'),
          instrument: { symbol: ticker },
          quantity,
          gross: moneyOf(amount, r.currency),
        });
        break;
      }
      case 'DIVIDEND': {
        const ticker = tickerOf(r);
        const net = amountOf(r, false);
        if (ticker === null || net === null) break;
        // Dividends outside the tax year do not affect the return.
        if (yearOf(r.date) !== taxYear) break;
        if (!pnl.present) {
          if (!pnlMissingReported) {
            pnlMissingReported = true;
            issues.push(fileIssue(BROKER, 'revolut-pnl-missing', file.name));
          }
          break;
        }
        const event = dividendEvent(
          r,
          ticker,
          net,
          pnl.incomeRows,
          issues,
          derivedDividendIds,
          base(r, 'DIVIDEND'),
        );
        if (event) events.push(event);
        break;
      }
      case 'DIVIDEND TAX (CORRECTION)': {
        const amount = amountOf(r, true);
        if (amount === null || yearOf(r.date) !== taxYear) break;
        const key = `${r.ticker.toUpperCase()}|${r.currency}`;
        const group = corrections.get(key) ?? [];
        group.push({ row: r, amount, used: false });
        corrections.set(key, group);
        break;
      }
      case 'STOCK SPLIT': {
        const ticker = tickerOf(r);
        const added = quantityOf(r);
        if (ticker === null || added === null) break;
        const key = ticker.toUpperCase();
        const before = running.get(key) ?? new Dec(0);
        if (!before.greaterThan(0)) {
          invalid(r.line, 'Quantity', r.quantityText);
          break;
        }
        const after = before.plus(added);
        running.set(key, after);
        const event: BrokerEvent = {
          ...base(r, 'SPLIT'),
          instrument: { symbol: ticker },
          quantityBefore: before.toFixed(),
          quantityAfter: after.toFixed(),
        };
        // The export does not say whether a trade on the split day was before or after the split.
        if ((rowsPerTickerDay.get(`${key}|${r.date}`) ?? 0) > 1) event.needsReview = SPLIT_SAME_DAY;
        events.push(event);
        break;
      }
      case 'CUSTODY FEE': {
        const amount = amountOf(r, true);
        if (amount === null) break;
        events.push({ ...base(r, 'FEE'), fees: moneyOf(amount.replace(/^-/, ''), r.currency) });
        break;
      }
      case 'CASH TOP-UP':
      case 'CASH WITHDRAWAL': {
        const amount = amountOf(r, true);
        if (amount === null) break;
        events.push({ ...base(r, 'CASH'), net: moneyOf(amount, r.currency) });
        break;
      }
      default: {
        if (EXCHANGE_TYPE.test(r.type)) {
          // A cash movement between currencies: it has no tax effect (broker FX rates are never used), so it is
          // kept as CASH with no instrument. The Ticker column holds the currency pair (e.g. EURUSD), not a share.
          const amount = amountOf(r, true);
          if (amount === null) break;
          events.push({ ...base(r, 'CASH'), net: moneyOf(amount, r.currency) });
        } else if (TRANSFER_TYPES.has(r.type)) {
          const event = base(r, 'INTERNAL_TRANSFER');
          if (r.ticker !== '') event.instrument = { symbol: r.ticker };
          if (r.quantityText !== '') {
            const q = parseQuantity(r.quantityText);
            if (q === null) {
              invalid(r.line, 'Quantity', r.quantityText);
              break;
            }
            event.quantity = q;
          }
          events.push(event);
        } else {
          issues.push(rowIssue(BROKER, 'unknown-row-type', file.name, r.line, { type: r.type }));
        }
      }
    }
  }

  // A tax correction is accepted only when an opposite row cancels it.
  for (const group of corrections.values()) {
    for (const c of group) {
      if (c.used) continue;
      const opposite = group.find((o) => !o.used && o !== c && dec(o.amount).plus(dec(c.amount)).isZero());
      if (opposite) {
        c.used = true;
        opposite.used = true;
      }
    }
    for (const c of group) {
      if (!c.used) {
        issues.push(
          rowIssue(BROKER, 'revolut-tax-correction', file.name, c.row.line, {
            symbol: c.row.ticker,
            amount: c.amount,
          }),
        );
      }
    }
  }
  issues.sort((a, b) => (a.source?.row ?? 0) - (b.source?.row ?? 0));

  const openQuestionUses: OpenQuestionUse[] =
    derivedDividendIds.length > 0
      ? [
          {
            id: 'revolut-dividend-gross',
            option: 'derive-from-withholding-ratio',
            eventIds: derivedDividendIds,
          },
        ]
      : [];
  return { events, issues, openQuestionUses, rowCount: dataRows.length };
}

/** Builds the DIVIDEND event of a tax-year dividend from its matching P&L row, or reports why it cannot. */
function dividendEvent(
  r: StatementRow,
  ticker: string,
  net: string,
  incomeRows: PnlIncomeRow[],
  issues: Issue[],
  derivedIds: string[],
  event: BrokerEvent,
): BrokerEvent | null {
  const file = event.source.file;
  const candidates = incomeRows.filter(
    (p) => p.symbol.toUpperCase() === ticker.toUpperCase() && p.date === r.utcDate,
  );
  const p = candidates[0];
  if (candidates.length !== 1 || p === undefined) {
    issues.push(
      rowIssue(BROKER, 'revolut-dividend-unmatched', file, r.line, { symbol: ticker, date: r.utcDate }),
    );
    return null;
  }
  const invalidPnl = (column: string, value: string): null => {
    issues.push(rowIssue(BROKER, 'invalid-value', p.file, p.line, { column, value }));
    return null;
  };
  const pnlGross = parseAmount(p.gross, p.currency);
  if (pnlGross === null || pnlGross.startsWith('-')) return invalidPnl('Gross amount', p.gross);
  const pnlTax = parseAmount(p.withholding, p.currency);
  if (pnlTax === null || pnlTax.startsWith('-')) return invalidPnl('Withholding tax', p.withholding);
  const pnlNet = parseAmount(p.net, p.currency);
  if (pnlNet === null || pnlNet.startsWith('-')) return invalidPnl('Net Amount', p.net);

  const withNet = { ...event, instrument: { symbol: ticker }, net: moneyOf(net, r.currency) };
  if (p.currency === r.currency) {
    if (dec(pnlNet).minus(dec(net)).abs().greaterThan('0.01')) {
      issues.push(
        rowIssue(BROKER, 'revolut-dividend-mismatch', file, r.line, {
          symbol: ticker,
          date: r.utcDate,
          statementNet: net,
          pnlNet,
        }),
      );
      return null;
    }
    return { ...withNet, gross: moneyOf(pnlGross, r.currency), taxWithheld: moneyOf(pnlTax, r.currency) };
  }

  // OPEN QUESTION: revolut-dividend-gross
  // The P&L is in another currency than the dividend: only its withholding ratio is used, applied to the net
  // amount in the original currency (never Revolut's own conversion).
  const grossDec = dec(pnlGross);
  if (grossDec.isZero()) return invalidPnl('Gross amount', p.gross);
  const ratio = dec(pnlTax).div(grossDec);
  if (ratio.greaterThanOrEqualTo(1)) return invalidPnl('Withholding tax', p.withholding);
  const gross = round2(dec(net).div(new Dec(1).minus(ratio)));
  const tax = gross.minus(dec(net));
  derivedIds.push(event.id);
  return { ...withNet, gross: moneyOf(fmt2(gross), r.currency), taxWithheld: moneyOf(fmt2(tax), r.currency) };
}
