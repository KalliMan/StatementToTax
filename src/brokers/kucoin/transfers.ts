import { dec } from '../../core/decimal';
import type { BrokerEvent } from '../../core/events';
import { cryptoInstrument, isFiat } from '../shared/crypto';
import type { DetectedFile } from '../types';
import { Dedupe, baseId, emptyResult, invalid, issueAt, nonNegative, positive, sourceOf } from './common';
import type { FileResult } from './common';
import { hasAll, hasTime, readTable, timeColumn, toIso } from './headers';

export type TransferKind = 'deposits' | 'withdrawals';

const BASE_COLUMNS = ['UID', 'Account Type', 'Coin', 'Amount', 'Fee', 'Status', 'Remarks'] as const;
const WITHDRAWAL_ADDRESS = 'Withdrawal Address/Account';

// VERIFY: column names are from open-source parsers and vendor guides, not from a real export.
export function looksLikeTransfers(header: readonly string[]): TransferKind | null {
  if (!hasAll(header, BASE_COLUMNS) || !hasTime(header, 'Time')) return null;
  return header.includes(WITHDRAWAL_ADDRESS) ? 'withdrawals' : 'deposits';
}

const OK = new Set(['SUCCESS']);
const SKIPPED = new Set(['FAILED', 'FAILURE', 'CANCELED', 'CANCELLED']);

export function readTransfers(file: DetectedFile, kind: TransferKind, dedupe: Dedupe): FileResult {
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
  const coinCol = col('Coin');
  const amountCol = col('Amount');
  const feeCol = col('Fee');
  const statusCol = col('Status');
  const hashCol = col('Hash');
  out.rowCount = rows.length;
  for (const row of rows) {
    const cell = (i: number): string => (i < 0 ? '' : (row.cells[i] ?? ''));
    const status = cell(statusCol);
    const key = status.toUpperCase();
    if (SKIPPED.has(key)) continue;
    if (!OK.has(key)) {
      out.issues.push(issueAt(file, row.line, 'kucoin-status', { status }));
      continue;
    }
    const coin = cell(coinCol);
    const amount = positive(cell(amountCol));
    if (coin === '') {
      out.issues.push(invalid(file, row.line, 'Coin', ''));
      continue;
    }
    if (amount === null) {
      out.issues.push(invalid(file, row.line, 'Amount', cell(amountCol)));
      continue;
    }
    const feeText = cell(feeCol);
    const fee = feeText === '' ? '0' : nonNegative(feeText);
    if (fee === null) {
      out.issues.push(invalid(file, row.line, 'Fee', feeText));
      continue;
    }
    const iso = toIso(cell(time.index), time.offset);
    if (iso === null) {
      out.issues.push(invalid(file, row.line, 'Time', cell(time.index)));
      continue;
    }

    const hash = cell(hashCol);
    const prefix = kind === 'deposits' ? 'dep' : 'wd';
    const byId = hash !== '';
    const dedupeKey = byId ? `${prefix}:hash:${hash}` : `${prefix}:row:${JSON.stringify(row.cells)}`;
    const signature = byId ? JSON.stringify([coin.toUpperCase(), amount, fee, iso]) : dedupeKey;
    const verdict = dedupe.check(dedupeKey, signature, file.name, byId);
    if (verdict === 'skip') continue;
    if (verdict === 'conflict') {
      out.issues.push(issueAt(file, row.line, 'kucoin-duplicate-conflict', { id: hash.slice(0, 12) }));
      continue;
    }
    if (isFiat(coin)) continue; // cash movements are not coin holdings

    const event: BrokerEvent = {
      id: baseId(file, row.line),
      source: sourceOf(file, row.line),
      time: iso,
      instrument: cryptoInstrument(coin),
      ...(kind === 'deposits'
        ? // VERIFY: whether Amount is the amount credited (after the fee) or before it.
          { type: 'TRANSFER_IN' as const, quantity: amount }
        : {
            type: 'TRANSFER_OUT' as const,
            // VERIFY: Amount is taken as what was sent; the fee is added, so the quantity is every coin that left.
            quantity: dec(amount).plus(fee).toFixed(),
            ...(dec(fee).greaterThan(0) ? { networkFee: fee } : {}),
          }),
    };
    out.events.push(event);
  }
  return out;
}
