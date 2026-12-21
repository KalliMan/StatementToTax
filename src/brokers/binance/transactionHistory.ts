import { Dec } from '../../core/decimal';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import { buildTradeEvents, cryptoInstrument, isFiat, normalizeCoin } from '../shared/crypto';
import type { CryptoTrade } from '../shared/crypto';
import { parseCsv } from '../shared/csv';
import type { CsvRow } from '../shared/csv';
import { headerMismatch, rowIssue } from '../shared/issues';
import type { DetectedFile } from '../types';
import { sidesOf } from './grouping';
import type { CoinSide, TradeRow } from './grouping';
import { classify } from './operations';
import type { Handling } from './operations';

const BROKER = 'binance';

export const COLUMNS = ['User_ID', 'UTC_Time', 'Account', 'Operation', 'Coin', 'Change', 'Remark'] as const;
export const COLUMNS_OLD = ['UTC_Time', 'Account', 'Operation', 'Coin', 'Change', 'Remark'] as const;

export function looksLikeTransactionHistory(rows: CsvRow[]): boolean {
  const header = rows[0];
  if (!header) return false;
  const joined = header.cells.join(',');
  return joined === COLUMNS.join(',') || joined === COLUMNS_OLD.join(',');
}

/** One data row, parsed and classified. `key` identifies identical rows across files. */
export interface ParsedRow {
  file: string;
  line: number;
  userId: string; // only used to keep accounts apart; never shown
  iso: string;
  timeText: string;
  account: string;
  operation: string;
  coin: string;
  change: Dec;
  key: string;
  handling: Handling;
}

export interface ParsedFile {
  rows: ParsedRow[];
  issues: Issue[];
  rowCount: number;
}

/** 'YYYY-MM-DD HH:MM:SS' or 'YY-MM-DD HH:MM:SS' (20YY), UTC → ISO 'YYYY-MM-DDTHH:MM:SSZ'. */
export function parseUtcTime(text: string): string | null {
  const m = /^(\d{2}|\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const year = m[1]!.length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  const [month, day, hour, minute, second] = [m[2], m[3], m[4], m[5], m[6]].map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  if (hour > 23 || minute > 59 || second > 59) return null;
  return `${year}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
}

/** A signed decimal, plain or in scientific notation ('1E-8'); null for anything else. Never a JS number. */
export function parseChange(text: string): Dec | null {
  const t = text.trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) return null;
  const value = new Dec(t);
  return value.isFinite() ? value : null;
}

export function parseTransactionHistory(file: DetectedFile): ParsedFile {
  const issues: Issue[] = [];
  const rows = parseCsv(file.text ?? '');
  const headerRow = rows[0];
  if (!headerRow) return { rows: [], issues, rowCount: 0 };
  const expected = headerRow.cells[0] === 'User_ID' ? COLUMNS : COLUMNS_OLD;
  const mismatch = headerMismatch(BROKER, file.name, headerRow.line, headerRow.cells, expected);
  if (mismatch) return { rows: [], issues: [mismatch], rowCount: 0 };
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
    const timeText = cell('UTC_Time');
    const iso = parseUtcTime(timeText);
    if (iso === null) {
      invalid(row.line, 'UTC_Time', timeText);
      continue;
    }
    const coinText = normalizeCoin(cell('Coin'));
    if (!/^[A-Z0-9]{1,20}$/.test(coinText)) {
      invalid(row.line, 'Coin', cell('Coin'));
      continue;
    }
    const change = parseChange(cell('Change'));
    if (change === null) {
      invalid(row.line, 'Change', cell('Change'));
      continue;
    }
    const operation = cell('Operation');
    const account = cell('Account');
    const handling = classify(operation, account);
    if (handling.kind === 'unsupported') {
      issues.push(
        rowIssue(BROKER, 'binance-operation-not-supported', file.name, row.line, {
          operation: operation || '-',
        }),
      );
      continue;
    }
    parsed.push({
      file: file.name,
      line: row.line,
      userId: cell('User_ID'),
      iso,
      timeText: timeText.trim(),
      account,
      operation,
      coin: coinText,
      change,
      key: JSON.stringify(row.cells),
      handling,
    });
  }
  return { rows: parsed, issues, rowCount: dataRows.length };
}

/**
 * Identical rows in several files (overlapping exports) count once: per User_ID, the larger count of identical rows
 * in any one file wins. Returns the rows to keep and how many were dropped (decision 11).
 */
export function mergeOverlap(files: ParsedRow[][]): { rows: ParsedRow[]; dropped: number } {
  const all: ParsedRow[] = [];
  let dropped = 0;
  for (const fromFile of files) {
    const have = new Map<string, number>();
    for (const r of all) have.set(r.key, (have.get(r.key) ?? 0) + 1);
    const seen = new Map<string, number>();
    for (const r of fromFile) {
      const nth = (seen.get(r.key) ?? 0) + 1;
      seen.set(r.key, nth);
      if (nth > (have.get(r.key) ?? 0)) all.push(r);
      else dropped += 1;
    }
  }
  return { rows: all, dropped };
}

export interface ReadResult {
  events: BrokerEvent[];
  issues: Issue[];
}

const src = (r: { file: string; line: number }): BrokerEvent['source'] => ({
  broker: BROKER,
  file: r.file,
  row: r.line,
});

export function buildEvents(rows: ParsedRow[]): ReadResult {
  const events: BrokerEvent[] = [];
  const issues: Issue[] = [];
  const tradeGroups = new Map<string, ParsedRow[]>();
  const internal = new Map<string, { sum: Dec; first: ParsedRow }>();

  for (const r of rows) {
    const h = r.handling;
    switch (h.kind) {
      case 'trade': {
        const key = JSON.stringify([r.userId, r.iso, r.account]);
        const list = tradeGroups.get(key) ?? [];
        list.push(r);
        tradeGroups.set(key, list);
        break;
      }
      case 'deposit':
      case 'withdraw': {
        if (isFiat(r.coin)) break; // fiat moves are not crypto events
        const deposit = h.kind === 'deposit';
        if (deposit ? !r.change.isPositive() : !r.change.isNegative()) {
          issues.push(
            rowIssue(BROKER, 'invalid-value', r.file, r.line, {
              column: 'Change',
              value: r.change.toFixed(),
            }),
          );
          break;
        }
        events.push({
          id: `${BROKER}:${r.file}:${r.line}`,
          source: src(r),
          type: deposit ? 'TRANSFER_IN' : 'TRANSFER_OUT',
          time: r.iso,
          instrument: cryptoInstrument(r.coin),
          quantity: r.change.abs().toFixed(),
        });
        break;
      }
      case 'reward': {
        if (isFiat(r.coin)) {
          issues.push(
            rowIssue(BROKER, 'binance-operation-not-supported', r.file, r.line, { operation: r.operation }),
          );
          break;
        }
        if (!r.change.isPositive()) {
          issues.push(
            rowIssue(BROKER, 'invalid-value', r.file, r.line, {
              column: 'Change',
              value: r.change.toFixed(),
            }),
          );
          break;
        }
        // OPEN QUESTION: crypto-rewards. Quantity only; the engine values it.
        events.push({
          id: `${BROKER}:${r.file}:${r.line}`,
          source: src(r),
          type: 'REWARD',
          time: r.iso,
          instrument: cryptoInstrument(r.coin),
          quantity: r.change.toFixed(),
        });
        break;
      }
      case 'internal': {
        // VERIFY: Binance may book the two sides of a move a second apart; a real file (step 0) will tell.
        const key = JSON.stringify([r.userId, r.iso, r.coin]);
        const have = internal.get(key);
        if (have) have.sum = have.sum.plus(r.change);
        else internal.set(key, { sum: r.change, first: r });
        break;
      }
      default:
        break; // 'ignore'
    }
  }

  for (const { sum, first } of internal.values()) {
    if (!sum.isZero()) {
      issues.push(
        rowIssue(BROKER, 'binance-transfer-unbalanced', first.file, first.line, {
          coin: first.coin,
          time: first.timeText,
        }),
      );
    }
  }

  for (const group of tradeGroups.values()) {
    const result = buildGroup(group);
    events.push(...result.events);
    issues.push(...result.issues);
  }
  return { events, issues };
}

function buildGroup(group: ParsedRow[]): ReadResult {
  const first = group[0]!;
  const rows: TradeRow[] = group.map((r) => ({
    line: r.line,
    operation: r.operation,
    coin: r.coin,
    change: r.change,
    fee: r.handling.kind === 'trade' && r.handling.fee,
    dust: r.handling.kind === 'trade' && r.handling.dust,
  }));
  const ambiguous = (): ReadResult => ({
    events: [],
    issues: [rowIssue(BROKER, 'binance-trade-ambiguous', first.file, first.line, { time: first.timeText })],
  });
  const sides = sidesOf(rows);
  if (sides.badFee || sides.down.length === 0 || sides.up.length === 0) return ambiguous();
  const id = (line: number): string => `${BROKER}:${first.file}:${line}`;
  const tradeId = id(first.line);
  const feeLegs = sides.fees.map((f) => ({ coin: f.coin, amount: f.amount.toFixed() }));
  const toIssue = (reason: string, coin: string): Issue =>
    reason === 'same-coin'
      ? rowIssue(BROKER, 'crypto-same-coin-trade', first.file, first.line, { coin })
      : rowIssue(BROKER, 'binance-trade-ambiguous', first.file, first.line, { time: first.timeText });

  const make = (trade: CryptoTrade, sell: CoinSide, buy: CoinSide, shared: string): ReadResult => {
    const built = buildTradeEvents(trade);
    if (!built.ok) return { events: [], issues: [toIssue(built.reason, trade.given.coin)] };
    const events = built.events.map((e): BrokerEvent => {
      const isSell = e.type === 'SELL';
      const line = isSell ? sell.firstLine : buy.firstLine;
      return {
        ...e,
        id: id(line),
        source: src({ file: first.file, line }),
        time: first.iso,
        ...(built.events.length === 2 ? { tradeId: shared } : {}),
      };
    });
    return { events, issues: [] };
  };

  // Dust ('Small Assets Exchange BNB'): several coins down, BNB rows up, paired in file order.
  // VERIFY: the pairing of the i-th coin given with the i-th BNB row is an assumption until a real file confirms it.
  if (sides.hasDust && sides.down.length > 1) {
    if (
      sides.fees.length > 0 ||
      sides.upRows.length !== sides.down.length ||
      sides.upRows.some((u) => u.coin !== sides.upRows[0]!.coin)
    ) {
      return ambiguous();
    }
    const events: BrokerEvent[] = [];
    const issues: Issue[] = [];
    sides.down.forEach((given, i) => {
      const got = sides.upRows[i]!;
      const r = make(
        {
          given: { coin: given.coin, amount: given.amount.toFixed() },
          received: { coin: got.coin, amount: got.amount.toFixed() },
          fees: [],
        },
        given,
        got,
        tradeId,
      );
      events.push(...r.events);
      issues.push(...r.issues);
    });
    return { events, issues };
  }

  if (sides.down.length !== 1 || sides.up.length !== 1) return ambiguous();
  const given = sides.down[0]!;
  const received = sides.up[0]!;
  return make(
    {
      given: { coin: given.coin, amount: given.amount.toFixed() },
      received: { coin: received.coin, amount: received.amount.toFixed() },
      fees: feeLegs,
    },
    given,
    received,
    tradeId,
  );
}
