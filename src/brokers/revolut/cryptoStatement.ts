import { sofiaDate, yearOf } from '../../core/dates';
import { dec } from '../../core/decimal';
import type { BrokerEvent, Instrument, Money } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseAmount, parseQuantity } from '../shared/amounts';
import { parseCsv } from '../shared/csv';
import type { CsvRow } from '../shared/csv';
import { headerMismatch, rowIssue } from '../shared/issues';
import type { DetectedFile, MigrationCandidate } from '../types';

const BROKER = 'revolut';

/** The crypto account statement (CSV) has exactly these columns, in this order. */
export const CRYPTO_COLUMNS = ['Symbol', 'Type', 'Quantity', 'Price', 'Value', 'Fees', 'Date'] as const;

export function looksLikeCryptoStatement(rows: CsvRow[]): boolean {
  const header = rows[0];
  return header !== undefined && header.cells.join(',') === CRYPTO_COLUMNS.join(',');
}

export interface CryptoStatementResult {
  events: BrokerEvent[];
  issues: Issue[];
  migrationCandidates: MigrationCandidate[];
  rowCount: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CURRENCY_MARKS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP' };
const SUPPORTED_CURRENCIES = ['EUR', 'BGN', 'USD', 'GBP'];

/** A buy and a sell in the same second are a possible token migration when their values differ by at most this. */
const MIGRATION_VALUE_TOLERANCE = '0.01';

interface CryptoTime {
  iso: string; // read as UTC
  clock: string; // 'HH:MM:SS'
  writtenDate: string; // the date as written in the file
}

/**
 * 'May 3, 2024, 4:05:06 PM' (a narrow no-break space may stand before AM/PM; there is no time zone) → an ISO time.
 * Never Date.parse. The time is read as UTC: the file does not say, so rows near midnight get a warning.
 */
export function parseCryptoDate(text: string): CryptoTime | null {
  const m =
    /^([A-Za-z]{3,9})\.? (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}):(\d{2})[\s\u202f\u00a0]*([AaPp][Mm])$/.exec(
      text.trim(),
    );
  if (!m) return null;
  const month = MONTHS.indexOf((m[1] as string).slice(0, 3).toLowerCase()) + 1;
  const day = Number(m[2]);
  const year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6]);
  if (month === 0 || hour < 1 || hour > 12 || minute > 59 || second > 59) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  const pm = (m[7] as string).toLowerCase() === 'pm';
  hour = (hour % 12) + (pm ? 12 : 0);
  const p2 = (n: number): string => String(n).padStart(2, '0');
  const date = `${String(year).padStart(4, '0')}-${p2(month)}-${p2(day)}`;
  const clock = `${p2(hour)}:${p2(minute)}:${p2(second)}`;
  return {
    iso: `${date}T${clock}Z`,
    clock,
    writtenDate: date,
  };
}

/** '1,234.56 BGN' or '€12.34' → the amount and its currency; null for any other style or currency. */
function parseMoney(text: string): Money | null {
  const t = text.trim();
  const mark = /^-?\s*([€$£])/.exec(t)?.[1] ?? /(?:^|\s)([A-Z]{3})(?:\s|$)/.exec(t)?.[1];
  if (mark === undefined) return null;
  const currency = CURRENCY_MARKS[mark] ?? mark;
  if (!SUPPORTED_CURRENCIES.includes(currency)) return null;
  const amount = parseAmount(t, currency);
  return amount === null ? null : { amount, currency };
}

interface ParsedRow {
  line: number;
  coin: string;
  type: string;
  time: CryptoTime;
  quantity: string;
  value?: Money;
  fees?: Money;
}

export function readCryptoStatement(file: DetectedFile): CryptoStatementResult {
  const issues: Issue[] = [];
  const empty = (): CryptoStatementResult => ({ events: [], issues, migrationCandidates: [], rowCount: 0 });
  const rows = parseCsv(file.text ?? '');
  const headerRow = rows[0];
  if (!headerRow) return empty();
  const mismatch = headerMismatch(BROKER, file.name, headerRow.line, headerRow.cells, CRYPTO_COLUMNS);
  if (mismatch) {
    issues.push(mismatch);
    return empty();
  }
  const header = headerRow.cells;
  const dataRows = rows.slice(1);
  const invalid = (line: number, column: string, value: string): void => {
    issues.push(rowIssue(BROKER, 'invalid-value', file.name, line, { column, value }));
  };

  const parsed: ParsedRow[] = [];
  for (const row of dataRows) {
    if (row.cells.length !== header.length) {
      invalid(row.line, 'row', row.cells.join(','));
      continue;
    }
    const cell = (name: string): string => row.cells[header.indexOf(name)] ?? '';
    const coin = cell('Symbol').toUpperCase();
    if (!/^[A-Z0-9]{1,20}$/.test(coin)) {
      invalid(row.line, 'Symbol', cell('Symbol'));
      continue;
    }
    const type = cell('Type');
    const time = parseCryptoDate(cell('Date'));
    if (time === null) {
      invalid(row.line, 'Date', cell('Date'));
      continue;
    }
    const quantity = parseQuantity(cell('Quantity'));
    if (quantity === null || !dec(quantity).greaterThan(0)) {
      invalid(row.line, 'Quantity', cell('Quantity'));
      continue;
    }
    const entry: ParsedRow = { line: row.line, coin, type, time, quantity };
    if (type === 'Buy' || type === 'Sell') {
      const value = parseMoney(cell('Value'));
      if (value === null || !dec(value.amount).greaterThan(0)) {
        invalid(row.line, 'Value', cell('Value'));
        continue;
      }
      const feesText = cell('Fees');
      // A bare zero carries no currency mark.
      const noFee = feesText === '' || /^0+(\.0+)?$/.test(feesText);
      const fees = noFee ? { amount: '0', currency: value.currency } : parseMoney(feesText);
      const zeroAny = fees !== null && dec(fees.amount).isZero();
      if (fees === null || dec(fees.amount).isNegative() || (!zeroAny && fees.currency !== value.currency)) {
        invalid(row.line, 'Fees', feesText);
        continue;
      }
      entry.value = value;
      entry.fees = { amount: fees.amount, currency: value.currency };
    }
    parsed.push(entry);
  }

  // The file is grouped by type, not by time: sort by time, keeping file order for equal times.
  parsed.sort((a, b) => (a.time.iso < b.time.iso ? -1 : a.time.iso > b.time.iso ? 1 : a.line - b.line));

  const instrumentOf = (coin: string): Instrument => ({
    symbol: `CRYPTO:${coin}`,
    name: coin,
    kind: 'crypto',
  });
  const events: BrokerEvent[] = [];
  const ambiguous: ParsedRow[] = [];
  const base = (r: ParsedRow, type: BrokerEvent['type']): BrokerEvent => ({
    id: `${BROKER}:${file.name}:${r.line}`,
    source: { broker: BROKER, file: file.name, row: r.line },
    type,
    time: r.time.iso,
    instrument: instrumentOf(r.coin),
    quantity: r.quantity,
  });

  for (const r of parsed) {
    // The file has no time zone: read as UTC, but it may already be local time. That only matters when the other
    // reading gives another tax year, or another BNB rate (a foreign currency; euro and leva have a fixed rate).
    const sofia = sofiaDate(r.time.iso);
    const foreign = r.value !== undefined && r.value.currency !== 'EUR' && r.value.currency !== 'BGN';
    if (sofia !== r.time.writtenDate && (yearOf(sofia) !== yearOf(r.time.writtenDate) || foreign)) {
      ambiguous.push(r);
    }
    switch (r.type) {
      case 'Buy':
      case 'Sell': {
        // The fee is on top of Value: a buy costs Value + Fees, a sale brings Value − Fees.
        const e = base(r, r.type === 'Buy' ? 'BUY' : 'SELL');
        e.gross = r.value as Money;
        e.fees = r.fees as Money;
        events.push(e);
        break;
      }
      case 'Staking reward':
        // OPEN QUESTION: crypto-rewards. The file has no value for it; only the quantity is kept.
        events.push(base(r, 'REWARD'));
        break;
      case 'Send':
        // OPEN QUESTION: crypto-transfer-out
        events.push(base(r, 'TRANSFER_OUT'));
        break;
      case 'Receive':
      case 'Deposit':
        issues.push(
          rowIssue(BROKER, 'revolut-crypto-transfer-in', file.name, r.line, {
            coin: r.coin,
            date: r.time.iso.slice(0, 10),
            quantity: r.quantity,
          }),
        );
        break;
      default:
        issues.push(rowIssue(BROKER, 'unknown-row-type', file.name, r.line, { type: r.type || '-' }));
    }
  }

  // One notice for the whole file, naming the first row.
  const [first] = ambiguous;
  if (first) {
    issues.push({
      severity: 'warning',
      code: 'revolut-crypto-time-near-midnight',
      source: { broker: BROKER, file: file.name, row: first.line },
      params: { count: String(ambiguous.length), date: first.time.writtenDate, time: first.time.clock },
    });
  }

  return {
    events,
    issues,
    migrationCandidates: findMigrations(events),
    rowCount: dataRows.length,
  };
}

/**
 * A Buy of one coin and a Sell of another in the same second, both without a fee and of about the same value, look
 * like a token that was renamed and migrated by its project. The file does not mark it, so the user decides
 * (OPEN QUESTION: crypto-token-migration). Only an unambiguous pair (one Buy and one Sell at that second) is offered.
 */
function findMigrations(events: BrokerEvent[]): MigrationCandidate[] {
  const bySecond = new Map<string, BrokerEvent[]>();
  for (const e of events) {
    if (e.type !== 'BUY' && e.type !== 'SELL') continue;
    const list = bySecond.get(e.time) ?? [];
    list.push(e);
    bySecond.set(e.time, list);
  }
  const candidates: MigrationCandidate[] = [];
  for (const [time, list] of bySecond) {
    const buys = list.filter((e) => e.type === 'BUY');
    const sells = list.filter((e) => e.type === 'SELL');
    const [buy] = buys;
    const [sell] = sells;
    if (buys.length !== 1 || sells.length !== 1 || !buy || !sell) continue;
    if (!buy.instrument || !sell.instrument || buy.instrument.symbol === sell.instrument.symbol) continue;
    if (!buy.gross || !sell.gross || buy.gross.currency !== sell.gross.currency) continue;
    if (!dec(buy.fees?.amount ?? '0').isZero() || !dec(sell.fees?.amount ?? '0').isZero()) continue;
    const bigger = dec(buy.gross.amount).greaterThan(dec(sell.gross.amount)) ? buy : sell;
    const smaller = bigger === buy ? sell : buy;
    const difference = dec((bigger.gross as Money).amount).minus(dec((smaller.gross as Money).amount));
    if (difference.greaterThan(dec((bigger.gross as Money).amount).times(MIGRATION_VALUE_TOLERANCE)))
      continue;
    candidates.push({
      id: `${sell.id}|${buy.id}`,
      time,
      sellEventId: sell.id,
      buyEventId: buy.id,
      from: sell.instrument,
      fromQuantity: sell.quantity as string,
      to: buy.instrument,
      toQuantity: buy.quantity as string,
    });
  }
  return candidates.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
}
