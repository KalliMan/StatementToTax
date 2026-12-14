import { yearOf } from '../../core/dates';
import { dec } from '../../core/decimal';
import type { Issue } from '../../core/issues';
import { parseAmount, parseQuantity } from '../shared/amounts';
import { parseUsDate } from '../shared/dates';
import { findColumns } from '../shared/headers';
import type { ColumnSpec } from '../shared/headers';
import { rowIssue } from '../shared/issues';
import type { XlsxSheet } from '../shared/xlsx';
import { BROKER, cellAt, headerMismatchIssue, headerOf, isValue, sheetSource } from './common';

/** The vest a Restricted Stock sale came from, with the price of the share on the vest day. */
export interface VestInfo {
  grant: string;
  date: string; // YYYY-MM-DD
  fmv: string; // Vest Date FMV, USD, exactly as in the file
}

export interface GainRow {
  fileName: string;
  sheet: string;
  source: string; // file · sheet
  row: number;
  symbol: string;
  planType: string; // upper case; '' when empty
  dateSold: string; // YYYY-MM-DD
  dateAcquired: string; // as in the file
  quantity: string | null; // only read for sales in the tax year or later
  proceeds: string | null; // only read for sales in the tax year or later, USD
  vest: VestInfo | null;
}

export interface GainsLossesData {
  rows: GainRow[];
  issues: Issue[];
  ignoredSheets: string[]; // sheets with a header that is not recognised
  rowCount: number;
}

/** Row 1 of the expanded export: it has the vest-day price. */
export function isGainsLossesHeader(header: readonly string[]): boolean {
  return ['Record Type', 'Date Sold', 'Total Proceeds', 'Vest Date FMV'].every((c) => header.includes(c));
}

/** Row 1 of the collapsed export: the same without the vest-day price. */
export function isCollapsedGainsLossesHeader(header: readonly string[]): boolean {
  return (
    ['Record Type', 'Date Sold', 'Total Proceeds'].every((c) => header.includes(c)) &&
    !header.includes('Vest Date FMV')
  );
}

const COLUMNS = {
  record: ['Record Type'],
  symbol: ['Symbol'],
  plan: ['Plan Type'],
  acquired: ['Date Acquired'],
  sold: ['Date Sold'],
  proceeds: ['Total Proceeds'],
  grant: ['Grant Number'],
  vestDate: ['Vest Date'],
  vestFmv: ['Vest Date FMV'],
} satisfies Record<string, ColumnSpec>;

/** Parses the Gains & Losses Expanded sheets of one file. `taxYear` tells which rows' amounts are needed. */
export function parseGainsLosses(fileName: string, sheets: XlsxSheet[], taxYear: number): GainsLossesData {
  const issues: Issue[] = [];
  const rows: GainRow[] = [];
  const ignoredSheets: string[] = [];
  let rowCount = 0;

  for (const sheet of sheets) {
    const header = headerOf(sheet);
    if (header === null) continue;
    if (!isGainsLossesHeader(header.cells)) {
      ignoredSheets.push(sheet.name);
      continue;
    }
    const source = sheetSource(fileName, sheet.name);
    const quantityName = header.cells.includes('Quantity') ? 'Quantity' : 'Qty.';
    const found = findColumns(header.cells, { ...COLUMNS, quantity: [quantityName] });
    if ('missing' in found) {
      issues.push(headerMismatchIssue(source, header.row, found.missing));
      continue;
    }
    const c = found.columns;
    const dataRows = sheet.rows.slice(1);
    rowCount += dataRows.length;

    for (const r of dataRows) {
      const cell = (index: number): string => cellAt(r.cells, index);
      const type = cell(c.record);
      if (isValue(type, 'Summary')) continue;
      if (!isValue(type, 'Sell')) {
        issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: type === '' ? '-' : type }));
        continue;
      }
      const invalid = (column: string, value: string): void => {
        issues.push(rowIssue(BROKER, 'invalid-value', source, r.row, { column, value }));
      };

      const symbol = cell(c.symbol);
      if (symbol === '') {
        invalid('Symbol', symbol);
        continue;
      }
      const soldText = cell(c.sold);
      const dateSold = parseUsDate(soldText);
      if (dateSold === null) {
        invalid('Date Sold', soldText);
        continue;
      }
      const planType = cell(c.plan).toUpperCase();

      let quantity: string | null = null;
      let proceeds: string | null = null;
      let bad = false;
      if (yearOf(dateSold) >= taxYear) {
        const quantityText = cell(c.quantity);
        quantity = parseQuantity(quantityText);
        if (quantity === null || !dec(quantity).greaterThan(0)) {
          invalid(quantityName, quantityText);
          bad = true;
        }
        const proceedsText = cell(c.proceeds);
        proceeds = parseAmount(proceedsText, 'USD');
        if (proceeds === null || proceeds.startsWith('-')) {
          invalid('Total Proceeds', proceedsText);
          bad = true;
        }
      }

      // The vest-day price of a Restricted Stock sale (used by the vest price, not by the sale itself).
      let vest: VestInfo | null = null;
      const fmvText = cell(c.vestFmv);
      const vestDateText = cell(c.vestDate);
      const grant = cell(c.grant);
      if (planType === 'RS' && fmvText !== '' && vestDateText !== '' && grant !== '') {
        const vestDate = parseUsDate(vestDateText);
        const fmv = parseAmount(fmvText, 'USD');
        if (vestDate === null) {
          invalid('Vest Date', vestDateText);
          bad = true;
        } else if (fmv === null || !dec(fmv).greaterThan(0)) {
          invalid('Vest Date FMV', fmvText);
          bad = true;
        } else {
          vest = { grant, date: vestDate, fmv };
        }
      }
      if (bad) continue;

      rows.push({
        fileName,
        sheet: sheet.name,
        source,
        row: r.row,
        symbol,
        planType,
        dateSold,
        dateAcquired: cell(c.acquired),
        quantity,
        proceeds,
        vest,
      });
    }
  }
  return { rows, issues, ignoredSheets, rowCount };
}
