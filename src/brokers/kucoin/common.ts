import { Dec, dec } from '../../core/decimal';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import { cryptoInstrument } from '../shared/crypto';
import { rowIssue } from '../shared/issues';
import type { DetectedFile } from '../types';

export const BROKER = 'kucoin';

export interface FileResult {
  events: BrokerEvent[];
  issues: Issue[];
  rowCount: number;
}

export const emptyResult = (): FileResult => ({ events: [], issues: [], rowCount: 0 });

export function sourceOf(file: DetectedFile, row: number): { broker: string; file: string; row: number } {
  return { broker: BROKER, file: file.name, row };
}

export function baseId(file: DetectedFile, row: number): string {
  return `${BROKER}:${file.name}:${row}`;
}

export function invalid(file: DetectedFile, row: number, column: string, value: string): Issue {
  return rowIssue(BROKER, 'invalid-value', file.name, row, { column, value });
}

// rowIssue takes the file name; wrapper keeps call sites short.
export function issueAt(
  file: DetectedFile,
  row: number,
  code: Parameters<typeof rowIssue>[1],
  params: Record<string, string> = {},
): Issue {
  return rowIssue(BROKER, code, file.name, row, params);
}

// A comma is only a thousands separator, and only with a dot decimal: '0,5' and '1,234' are refused, never guessed.
const PLAIN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d{1,2})?$/;
const GROUPED = /^[+-]?[1-9]\d{0,2}(,\d{3})+\.\d+$/;

/** A plain decimal string (scientific notation accepted, written out in full), or null when not a number. */
export function number(cell: string): string | null {
  let t = cell.trim();
  if (GROUPED.test(t)) t = t.replaceAll(',', '');
  return PLAIN.test(t) ? new Dec(t).toFixed() : null;
}

export function positive(cell: string): string | null {
  const n = number(cell);
  return n !== null && dec(n).greaterThan(0) ? n : null;
}

export function nonNegative(cell: string): string | null {
  const n = number(cell);
  return n !== null && !dec(n).isNegative() ? n : null;
}

export { cryptoInstrument };

/**
 * Remembers what each id looked like in the files read so far. An identical row seen again (overlapping exports)
 * counts once; the same id with other content stops the run. Rows without an id (`byId` false) are the same only
 * when they come from different files: two identical rows inside one file are two real events.
 */
export class Dedupe {
  private seen = new Map<string, { file: string; signature: string }>();

  /** 'new' to read the row, 'skip' for a repeat, 'conflict' when the same id has different content. */
  check(key: string, signature: string, file: string, byId: boolean): 'new' | 'skip' | 'conflict' {
    const previous = this.seen.get(key);
    if (!previous) {
      this.seen.set(key, { file, signature });
      return 'new';
    }
    if (previous.signature !== signature) return 'conflict';
    if (!byId && previous.file === file) return 'new';
    return 'skip';
  }

  /** `check` for a row that may be repeated: true when it must not be read, reporting a conflict by its `id`. */
  skips(
    out: FileResult,
    file: DetectedFile,
    row: number,
    { key, signature, byId, id }: { key: string; signature: string; byId: boolean; id: string },
  ): boolean {
    const verdict = this.check(key, signature, file.name, byId);
    if (verdict === 'conflict') out.issues.push(issueAt(file, row, 'kucoin-duplicate-conflict', { id }));
    return verdict !== 'new';
  }
}
