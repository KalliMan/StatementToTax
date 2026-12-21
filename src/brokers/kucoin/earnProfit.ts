import type { BrokerEvent } from '../../core/events';
import { cryptoInstrument, isFiat } from '../shared/crypto';
import type { DetectedFile } from '../types';
import { Dedupe, baseId, emptyResult, invalid, issueAt, positive, sourceOf } from './common';
import type { FileResult } from './common';
import { hasAll, hasTime, readTable, timeColumn, toIso } from './headers';

// VERIFY: column names are from open-source parsers and vendor guides, not from a real export.
export function looksLikeEarnProfit(header: readonly string[]): boolean {
  return (
    hasAll(header, [
      'UID',
      'Account Type',
      'Order ID',
      'Staked Coin',
      'Product Type',
      'Earnings Coin',
      'Amount',
    ]) && hasTime(header, 'Time')
  );
}

export function readEarnProfit(file: DetectedFile, dedupe: Dedupe): FileResult {
  const out = emptyResult();
  const table = file.text === null ? null : readTable(file.text);
  if (!table) return out;
  const { header, rows } = table;
  const time = timeColumn(header, 'Time');
  if (time === null || time === 'no-zone') {
    out.issues.push(issueAt(file, 0, 'kucoin-time-zone-missing', { column: 'Time' }));
    return out;
  }
  const col = (name: string): number => header.indexOf(name);
  out.rowCount = rows.length;
  for (const row of rows) {
    const cell = (i: number): string => row.cells[i] ?? '';
    const orderId = cell(col('Order ID'));
    const coin = cell(col('Earnings Coin'));
    const amount = positive(cell(col('Amount')));
    if (orderId === '') {
      out.issues.push(invalid(file, row.line, 'Order ID', ''));
      continue;
    }
    if (coin === '') {
      out.issues.push(invalid(file, row.line, 'Earnings Coin', ''));
      continue;
    }
    if (amount === null) {
      out.issues.push(invalid(file, row.line, 'Amount', cell(col('Amount'))));
      continue;
    }
    const iso = toIso(cell(time.index), time.offset);
    if (iso === null) {
      out.issues.push(invalid(file, row.line, 'Time', cell(time.index)));
      continue;
    }
    const signature = JSON.stringify([amount, cell(col('Staked Coin')), cell(col('Product Type'))]);
    const verdict = dedupe.check(`earn:${orderId}|${iso}|${coin.toUpperCase()}`, signature, file.name, true);
    if (verdict === 'skip') continue;
    if (verdict === 'conflict') {
      out.issues.push(issueAt(file, row.line, 'kucoin-duplicate-conflict', { id: orderId }));
      continue;
    }
    if (isFiat(coin)) continue; // interest in cash is not a coin reward
    const event: BrokerEvent = {
      id: baseId(file, row.line),
      source: sourceOf(file, row.line),
      type: 'REWARD',
      time: iso,
      instrument: cryptoInstrument(coin),
      quantity: amount,
    };
    out.events.push(event);
  }
  return out;
}
