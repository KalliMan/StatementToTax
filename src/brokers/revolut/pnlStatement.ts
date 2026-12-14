import type { Instrument } from '../../core/events';
import type { Issue } from '../../core/issues';
import { parseCsv } from '../shared/csv';
import type { CsvRow } from '../shared/csv';
import { headerMismatch, rowIssue } from '../shared/issues';
import type { DetectedFile } from '../types';

const BROKER = 'revolut';

export const SELLS_TITLE = 'Income from Sells';
export const OTHER_INCOME_TITLE = 'Other income & fees';

const SELLS_COLUMNS = [
  'Date acquired',
  'Date sold',
  'Symbol',
  'Security name',
  'ISIN',
  'Country',
  'Quantity',
  'Cost basis',
  'Gross proceeds',
  'Gross PnL',
  'Currency',
] as const;

const OTHER_INCOME_COLUMNS = [
  'Date',
  'Symbol',
  'Security name',
  'ISIN',
  'Country',
  'Gross amount',
  'Withholding tax',
  'Net Amount',
  'Currency',
] as const;

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const COUNTRY = /^[A-Z]{2}$/;

/** A row of "Other income & fees". The amounts are kept as written; they are parsed only when a dividend uses them. */
export interface PnlIncomeRow {
  file: string;
  line: number;
  date: string;
  symbol: string;
  currency: string;
  gross: string;
  withholding: string;
  net: string;
}

export interface PnlParseResult {
  instruments: Instrument[];
  incomeRows: PnlIncomeRow[];
  issues: Issue[];
  rowCount: number;
}

/** True when the first non-empty line is the title of the first section. */
export function isPnlStatement(rows: CsvRow[]): boolean {
  const first = rows[0];
  return first !== undefined && first.cells[0] === SELLS_TITLE && first.cells.slice(1).every((c) => c === '');
}

function sectionTitle(row: CsvRow): string | null {
  const title = row.cells[0];
  if (title !== SELLS_TITLE && title !== OTHER_INCOME_TITLE) return null;
  return row.cells.slice(1).every((c) => c === '') ? title : null;
}

/** Instrument info of a row, or null when the row has no symbol. Pushes an issue for a malformed ISIN or country. */
function instrumentOf(
  file: string,
  row: CsvRow,
  cell: (name: string) => string,
  issues: Issue[],
): Instrument | null {
  const symbol = cell('Symbol');
  if (symbol === '') return null;
  const isin = cell('ISIN');
  const country = cell('Country');
  // In the income section Revolut writes the payment, not the company (e.g. 'Microsoft Corp dividend').
  const name = cell('Security name')
    .replace(/\s+dividend$/i, '')
    .trim();
  let valid = true;
  if (isin !== '' && !ISIN.test(isin)) {
    issues.push(rowIssue(BROKER, 'invalid-value', file, row.line, { column: 'ISIN', value: isin }));
    valid = false;
  }
  if (country !== '' && !COUNTRY.test(country)) {
    issues.push(rowIssue(BROKER, 'invalid-value', file, row.line, { column: 'Country', value: country }));
    valid = false;
  }
  if (!valid) return null;
  const instrument: Instrument = { symbol };
  if (isin !== '') instrument.isin = isin;
  if (name !== '') instrument.name = name;
  if (country !== '') instrument.country = country;
  return instrument;
}

export function parsePnlStatement(file: DetectedFile): PnlParseResult {
  const issues: Issue[] = [];
  const instruments: Instrument[] = [];
  const incomeRows: PnlIncomeRow[] = [];
  let rowCount = 0;

  type Section = { title: string; columns: readonly string[]; header: string[] | null; skip: boolean };
  let section: Section | null = null;

  for (const row of parseCsv(file.text ?? '')) {
    const title = sectionTitle(row);
    if (title !== null) {
      const columns = title === SELLS_TITLE ? SELLS_COLUMNS : OTHER_INCOME_COLUMNS;
      section = { title, columns, header: null, skip: false };
      continue;
    }
    if (section === null) {
      // Data before any section title: the file is not what its first line promised.
      issues.push(
        rowIssue(BROKER, 'invalid-value', file.name, row.line, { column: 'row', value: row.cells.join(',') }),
      );
      continue;
    }
    if (section.skip) continue;
    if (section.header === null) {
      const mismatch = headerMismatch(BROKER, file.name, row.line, row.cells, section.columns);
      if (mismatch) {
        issues.push(mismatch);
        section.skip = true;
      } else {
        section.header = row.cells;
      }
      continue;
    }
    rowCount += 1;
    if (row.cells.length !== section.header.length) {
      issues.push(
        rowIssue(BROKER, 'invalid-value', file.name, row.line, { column: 'row', value: row.cells.join(',') }),
      );
      continue;
    }
    const header = section.header;
    const cell = (name: string): string => row.cells[header.indexOf(name)] ?? '';
    const instrument = instrumentOf(file.name, row, cell, issues);
    if (instrument) instruments.push(instrument);
    if (section.title === OTHER_INCOME_TITLE) {
      incomeRows.push({
        file: file.name,
        line: row.line,
        date: cell('Date'),
        symbol: cell('Symbol'),
        currency: cell('Currency'),
        gross: cell('Gross amount'),
        withholding: cell('Withholding tax'),
        net: cell('Net Amount'),
      });
    }
  }
  return { instruments, incomeRows, issues, rowCount };
}
