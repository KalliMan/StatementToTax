import { sofiaDate } from '../../core/dates';
import type { Issue } from '../../core/issues';
import type { CsvRow } from '../shared/csv';
import { rowIssue } from '../shared/issues';

export const BROKER = 'ibkr';

/** One Data row of a section with its cells by column name, and the line of the Header row it was read with. */
export interface SectionRow {
  line: number;
  headerLine: number;
  cells: Record<string, string>;
}

export interface ParsedStatement {
  sections: Map<string, SectionRow[]>;
  issues: Issue[];
  rowCount: number; // Data rows of the whole file
}

const ROW_KINDS = new Set(['Header', 'Data', 'SubTotal', 'Total', 'Notes']);

/** True when the first non-empty row is the first line of an Activity Statement. */
export function isActivityStatement(rows: CsvRow[]): boolean {
  const first = rows[0]?.cells;
  return (
    first !== undefined &&
    first[0] === 'Statement' &&
    first[1] === 'Header' &&
    first[2] === 'Field Name' &&
    first[3] === 'Field Value'
  );
}

/**
 * Splits an Activity Statement into sections. Every line is `Section,RowKind,...`; a section may have several Header
 * rows (for example Trades has one per asset category) and each Data row uses the latest Header of its section. Only
 * Data rows are returned. Sections in `ignored` are not checked at all. Data rows whose first column, Currency or
 * Asset Category starts with "Total" are sums and are left out.
 */
export function parseActivityStatement(
  rows: CsvRow[],
  file: string,
  ignored: ReadonlySet<string>,
): ParsedStatement {
  const sections = new Map<string, SectionRow[]>();
  const issues: Issue[] = [];
  const headers = new Map<string, { line: number; columns: string[] }>();
  let rowCount = 0;
  for (const row of rows) {
    const [section = '', kind = ''] = row.cells;
    if (kind === 'Data') rowCount += 1;
    if (ignored.has(section)) continue;
    if (!ROW_KINDS.has(kind)) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file, row.line, { column: 'row', value: row.cells.join(',') }),
      );
      continue;
    }
    const values = row.cells.slice(2);
    if (kind === 'Header') {
      headers.set(section, { line: row.line, columns: values });
      continue;
    }
    if (kind !== 'Data') continue;
    const header = headers.get(section);
    if (!header || values.length !== header.columns.length) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file, row.line, { column: 'row', value: row.cells.join(',') }),
      );
      continue;
    }
    const cells: Record<string, string> = {};
    header.columns.forEach((name, i) => {
      if (name !== '') cells[name] = values[i] ?? '';
    });
    const isSum = [values[0], cells['Currency'], cells['Asset Category']].some((v) =>
      (v ?? '').startsWith('Total'),
    );
    if (isSum) continue;
    const list = sections.get(section) ?? [];
    list.push({ line: row.line, headerLine: header.line, cells });
    sections.set(section, list);
  }
  return { sections, issues, rowCount };
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isoOf(month: string, day: string, year: string): string | null {
  const m = MONTHS.indexOf(month) + 1;
  if (m === 0) return null;
  const date = `${year}-${String(m).padStart(2, '0')}-${day.padStart(2, '0')}`;
  try {
    return sofiaDate(date);
  } catch {
    return null;
  }
}

/** '"January 1, 2026 - December 31, 2026"' → { start: '2026-01-01', end: '2026-12-31' }, or null. */
export function parsePeriod(text: string): { start: string; end: string } | null {
  const m = /^([A-Za-z]+) (\d{1,2}), (\d{4}) - ([A-Za-z]+) (\d{1,2}), (\d{4})$/.exec(text.trim());
  if (!m) return null;
  const start = isoOf(m[1] as string, m[2] as string, m[3] as string);
  const end = isoOf(m[4] as string, m[5] as string, m[6] as string);
  if (start === null || end === null || end < start) return null;
  return { start, end };
}

/** IBKR numbers: a dot decimal, commas only as thousands separators ('1,234.5'). Null for anything else. */
export function parseNumber(text: string): string | null {
  if (/^-?\d+(\.\d+)?$/.test(text)) return text;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) return text.replaceAll(',', '');
  return null;
}

/** 'YYYY-MM-DD' that is a real date, or null. */
export function parseIsoDate(text: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  try {
    return sofiaDate(text);
  } catch {
    return null;
  }
}
