import type { CsvRow } from '../shared/csv';
import { parseCsv } from '../shared/csv';

/** KuCoin writes the export's time zone into the header of each time column: `Filled Time(UTC+08:00)`. */
const ZONE = /^\((UTC|UTC[+-]\d{2}:\d{2})\)$/;

export interface TimeColumn {
  index: number;
  offset: string; // 'Z' or '+08:00'
}

export type TimeColumnResult = TimeColumn | 'no-zone' | null;

/** The column named `base` with or without a zone; 'no-zone' when its header carries no valid zone, null if absent. */
export function timeColumn(header: readonly string[], base: string): TimeColumnResult {
  for (let i = 0; i < header.length; i++) {
    const cell = header[i] ?? '';
    if (cell === base) return 'no-zone';
    if (!cell.startsWith(`${base}(`)) continue;
    const match = ZONE.exec(cell.slice(base.length));
    if (!match) return 'no-zone';
    const zone = match[1] as string;
    return { index: i, offset: zone === 'UTC' ? 'Z' : zone.slice(3) };
  }
  return null;
}

/** `YYYY-MM-DD HH:MM:SS` in the file's zone → ISO 8601 with that offset; null when the cell is not a time. */
export function toIso(cell: string, offset: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(cell.trim());
  if (!match) return null;
  return `${match[1]}T${match[2]}${offset}`;
}

export interface Table {
  header: string[];
  rows: CsvRow[]; // data rows, without the "No matching records found." rows
}

export function readTable(text: string): Table | null {
  const all = parseCsv(text);
  const [first, ...rest] = all;
  if (!first) return null;
  return {
    header: first.cells,
    rows: rest.filter((r) => r.cells[0]?.toLowerCase() !== 'no matching records found.'),
  };
}

export function hasAll(header: readonly string[], names: readonly string[]): boolean {
  return names.every((n) => header.includes(n));
}

export function hasTime(header: readonly string[], base: string): boolean {
  return timeColumn(header, base) !== null;
}
