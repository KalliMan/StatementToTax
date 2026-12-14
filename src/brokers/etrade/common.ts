import type { Issue } from '../../core/issues';
import { rowIssue } from '../shared/issues';
import type { XlsxSheet } from '../shared/xlsx';

export const BROKER = 'etrade';

/** How a sheet is named in the source of an event or issue: file name and sheet name. */
export function sheetSource(fileName: string, sheetName: string): string {
  return `${fileName} · ${sheetName}`;
}

/** The header cells of a sheet: its first non-empty row. */
export function headerOf(sheet: XlsxSheet): { row: number; cells: string[] } | null {
  return sheet.rows[0] ?? null;
}

export function headerMismatchIssue(source: string, headerRow: number, missing: string[]): Issue {
  return rowIssue(BROKER, 'header-mismatch', source, headerRow, {
    file: source,
    missing: missing.join(', '),
    unexpected: '-',
  });
}

/** Cell text by column index, '' when the row is shorter. */
export function cellAt(cells: readonly string[], index: number): string {
  return cells[index] ?? '';
}

/** Case-insensitive comparison of a cell with a known value. */
export function isValue(cell: string, value: string): boolean {
  return cell.trim().toUpperCase() === value.toUpperCase();
}
