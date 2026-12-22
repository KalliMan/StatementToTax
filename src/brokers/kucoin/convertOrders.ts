import type { BrokerEvent } from '../../core/events';
import { buildTradeEvents } from '../shared/crypto';
import type { Leg } from '../shared/crypto';
import type { DetectedFile } from '../types';
import { BROKER, Dedupe, baseId, emptyResult, invalid, issueAt, positive, sourceOf } from './common';
import type { FileResult } from './common';
import { hasAll, hasTime, readTable, timeColumn, toIso } from './headers';

// VERIFY: column names are from open-source parsers and vendor guides, not from a real export.
export function looksLikeConvertOrders(header: readonly string[]): boolean {
  return (
    hasAll(header, ['UID', 'Account Type', 'Sell', 'Buy', 'Status']) && hasTime(header, 'Time of Update')
  );
}

const OK = new Set(['SUCCESS']);
const SKIPPED = new Set(['FAILED', 'FAILURE', 'CANCELED', 'CANCELLED']);

/** `1.5 USDT` → amount and coin. */
function leg(cell: string): Leg | null {
  const match = /^(\S+)\s+(\S+)$/.exec(cell.trim());
  if (!match) return null;
  const amount = positive(match[1] as string);
  return amount === null ? null : { coin: match[2] as string, amount };
}

export function readConvertOrders(file: DetectedFile, dedupe: Dedupe): FileResult {
  const out = emptyResult();
  const table = file.text === null ? null : readTable(file.text);
  if (!table) return out;
  const { header, rows } = table;
  const time = timeColumn(header, 'Time of Update');
  if (time === null || time === 'no-zone') {
    out.issues.push(issueAt(file, 0, 'kucoin-time-zone-missing', { column: 'Time of Update' }));
    return out;
  }
  const sellCol = header.indexOf('Sell');
  const buyCol = header.indexOf('Buy');
  const statusCol = header.indexOf('Status');
  out.rowCount = rows.length;
  for (const row of rows) {
    const cell = (i: number): string => row.cells[i] ?? '';
    const status = cell(statusCol);
    const key = status.toUpperCase();
    if (SKIPPED.has(key)) continue;
    if (!OK.has(key)) {
      out.issues.push(issueAt(file, row.line, 'kucoin-status', { status }));
      continue;
    }
    const given = leg(cell(sellCol));
    if (!given) {
      out.issues.push(invalid(file, row.line, 'Sell', cell(sellCol)));
      continue;
    }
    const received = leg(cell(buyCol));
    if (!received) {
      out.issues.push(invalid(file, row.line, 'Buy', cell(buyCol)));
      continue;
    }
    const iso = toIso(cell(time.index), time.offset);
    if (iso === null) {
      out.issues.push(invalid(file, row.line, 'Time of Update', cell(time.index)));
      continue;
    }
    // No order id in this export: the whole row identifies it.
    const wholeRow = JSON.stringify(row.cells);
    const rowKey = `convert:${wholeRow}`;
    if (dedupe.skips(out, file, row.line, { key: rowKey, signature: wholeRow, byId: false, id: wholeRow }))
      continue;

    const built = buildTradeEvents({ given, received, fees: [] });
    if (!built.ok) {
      if (built.reason === 'same-coin') {
        out.issues.push(issueAt(file, row.line, 'crypto-same-coin-trade', { coin: given.coin }));
      } else {
        out.issues.push(invalid(file, row.line, 'Buy', cell(buyCol)));
      }
      continue;
    }
    const id = baseId(file, row.line);
    const two = built.events.length === 2;
    for (const e of built.events) {
      const event: BrokerEvent = {
        ...e,
        id: two ? `${id}:${e.type === 'SELL' ? 'sell' : 'buy'}` : id,
        source: sourceOf(file, row.line),
        time: iso,
        ...(two ? { tradeId: `${BROKER}-convert:${file.name}:${row.line}` } : {}),
      };
      out.events.push(event);
    }
  }
  return out;
}
