import { dec } from '../../core/decimal';
import type { BrokerEvent } from '../../core/events';
import { buildTradeEvents } from '../shared/crypto';
import type { Leg } from '../shared/crypto';
import type { DetectedFile } from '../types';
import { BROKER, Dedupe, baseId, emptyResult, invalid, issueAt, nonNegative, sourceOf } from './common';
import type { FileResult } from './common';
import { hasAll, hasTime, readTable, timeColumn, toIso } from './headers';

export const SPOT_REQUIRED = [
  'UID',
  'Account Type',
  'Order ID',
  'Symbol',
  'Side',
  'Avg. Filled Price',
  'Filled Amount',
  'Filled Volume',
  'Fee',
  'Fee Currency',
] as const;

// VERIFY: column names are from open-source parsers and vendor guides, not from a real export.
export function looksLikeSpotOrders(header: readonly string[]): boolean {
  return hasAll(header, SPOT_REQUIRED) && hasTime(header, 'Filled Time');
}

const FILLED = new Set(['DONE', 'FILLED', 'DEAL', 'PARTIAL_FILLED', 'PARTIALLY_FILLED']);
const CANCELLED = new Set(['CANCELED', 'CANCELLED']);

export function readSpotOrders(file: DetectedFile, dedupe: Dedupe): FileResult {
  const out = emptyResult();
  const table = file.text === null ? null : readTable(file.text);
  if (!table) return out;
  const { header, rows } = table;
  const time = timeColumn(header, 'Filled Time');
  if (time === null || time === 'no-zone') {
    out.issues.push(issueAt(file, 0, 'kucoin-time-zone-missing', { column: 'Filled Time' }));
    return out;
  }
  const idx = (name: string): number => header.indexOf(name);
  const cols = {
    orderId: idx('Order ID'),
    symbol: idx('Symbol'),
    side: idx('Side'),
    amount: idx('Filled Amount'),
    volume: idx('Filled Volume'),
    fee: idx('Fee'),
    feeCoin: idx('Fee Currency'),
    status: idx('Status'),
  };
  out.rowCount = rows.length;
  for (const row of rows) {
    const cell = (i: number): string => (i < 0 ? '' : (row.cells[i] ?? ''));
    const bad = (column: string, value: string): void => {
      out.issues.push(invalid(file, row.line, column, value));
    };

    const status = cols.status >= 0 ? cell(cols.status) : '';
    const statusKey = status.toUpperCase();
    if (cols.status >= 0 && !FILLED.has(statusKey) && !CANCELLED.has(statusKey)) {
      out.issues.push(issueAt(file, row.line, 'kucoin-status', { status }));
      continue;
    }

    const amount = nonNegative(cell(cols.amount));
    if (amount === null) {
      bad('Filled Amount', cell(cols.amount));
      continue;
    }
    // Only the filled part counts: an order without a fill (cancelled, or no status) is skipped.
    if (dec(amount).isZero()) continue;

    const volume = nonNegative(cell(cols.volume));
    if (volume === null || dec(volume).isZero()) {
      bad('Filled Volume', cell(cols.volume));
      continue;
    }
    const parts = cell(cols.symbol).split('-');
    const [base, quote] = parts;
    if (parts.length !== 2 || !base || !quote) {
      bad('Symbol', cell(cols.symbol));
      continue;
    }
    const sideKey = cell(cols.side).toUpperCase();
    if (sideKey !== 'BUY' && sideKey !== 'SELL') {
      bad('Side', cell(cols.side));
      continue;
    }
    const iso = toIso(cell(time.index), time.offset);
    if (iso === null) {
      bad('Filled Time', cell(time.index));
      continue;
    }
    const orderId = cell(cols.orderId);
    if (orderId === '') {
      bad('Order ID', '');
      continue;
    }

    const fees: Leg[] = [];
    const feeText = cell(cols.fee);
    if (feeText !== '') {
      const fee = nonNegative(feeText);
      if (fee === null) {
        bad('Fee', feeText);
        continue;
      }
      if (!dec(fee).isZero()) {
        const feeCoin = cell(cols.feeCoin);
        if (feeCoin === '') {
          bad('Fee Currency', '');
          continue;
        }
        fees.push({ coin: feeCoin, amount: fee });
      }
    }

    const signature = JSON.stringify([base, quote, sideKey, amount, volume, fees, iso]);
    const verdict = dedupe.check(`spot:${orderId}`, signature, file.name, true);
    if (verdict === 'skip') continue;
    if (verdict === 'conflict') {
      out.issues.push(issueAt(file, row.line, 'kucoin-duplicate-conflict', { id: orderId }));
      continue;
    }

    // Filled amount and volume are taken as written; the price column and the USDT-valued volume are never used.
    const baseLeg: Leg = { coin: base, amount };
    const quoteLeg: Leg = { coin: quote, amount: volume };
    const built = buildTradeEvents(
      sideKey === 'BUY'
        ? { given: quoteLeg, received: baseLeg, fees }
        : { given: baseLeg, received: quoteLeg, fees },
    );
    if (!built.ok) {
      if (built.reason === 'same-coin') {
        out.issues.push(issueAt(file, row.line, 'crypto-same-coin-trade', { coin: base }));
      } else {
        bad('Fee', feeText);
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
        ...(two ? { tradeId: `${BROKER}:${orderId}` } : {}),
      };
      out.events.push(event);
    }
  }
  return out;
}
