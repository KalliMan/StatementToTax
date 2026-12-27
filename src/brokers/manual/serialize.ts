import type { ManualDraft } from './validate';
import { validateManualEntry } from './validate';
import type { ManualEntry, ManualKind } from './types';

const FORMAT = 'statementtotax-manual';
const VERSION = 1;
const KINDS: readonly string[] = ['lot', 'sale', 'dividend', 'split', 'payout'] satisfies ManualKind[];
const STRING_FIELDS = [
  'label',
  'name',
  'isin',
  'country',
  'instrumentKind',
  'date',
  'currency',
  'quantity',
  'totalCost',
  'proceeds',
  'gross',
  'taxWithheld',
  'from',
  'to',
  'tool',
  'amount',
] as const;

export type ManualLoadError = 'invalidFile' | 'unsupportedVersion' | 'invalidEntry';

/** The entries as the text of a JSON file the user keeps on their device (the ids are not saved). */
export function entriesToJson(entries: ManualEntry[]): string {
  const saved = entries.map((entry) =>
    Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'id')),
  );
  return JSON.stringify({ format: FORMAT, version: VERSION, entries: saved }, null, 2);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A saved entry as a form draft; null when it has an unknown kind or a value that is not text. */
function toDraft(value: unknown): ManualDraft | null {
  if (!isRecord(value) || typeof value.kind !== 'string' || !KINDS.includes(value.kind)) return null;
  const draft: ManualDraft = { kind: value.kind as ManualKind };
  for (const field of STRING_FIELDS) {
    const item = value[field];
    if (item === undefined) continue;
    if (typeof item !== 'string') return null;
    draft[field] = item;
  }
  return draft;
}

/** Reads a saved file. Every entry is validated again; the first invalid one rejects the whole file (1-based index). */
export function entriesFromJson(
  text: string,
  taxYear: number,
): { entries: ManualEntry[] } | { error: ManualLoadError; index?: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'invalidFile' };
  }
  if (!isRecord(data) || data.format !== FORMAT || !Array.isArray(data.entries)) {
    return { error: 'invalidFile' };
  }
  if (typeof data.version !== 'number') return { error: 'invalidFile' };
  if (data.version !== VERSION) return { error: 'unsupportedVersion' };

  const entries: ManualEntry[] = [];
  for (const [i, item] of data.entries.entries()) {
    const draft = toDraft(item);
    const result = draft ? validateManualEntry(draft, taxYear, crypto.randomUUID()) : null;
    if (result === null || 'errors' in result) return { error: 'invalidEntry', index: i + 1 };
    entries.push(result.entry);
  }
  return { entries };
}
