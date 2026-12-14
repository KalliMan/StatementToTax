// Made-up E*Trade workbooks for the tests (symbol ACME, invented dates and amounts, tax year 2026). Never put values
// from a real file here. Import this file only from tests.
import { buildXlsx } from '../shared/xlsxBuilder';
import type { BuilderCell, BuilderSheet } from '../shared/xlsxBuilder';

const n = (value: string): BuilderCell => ({ n: value });

export const HISTORY_FILE = 'BenefitHistory.xlsx';
export const GL_2026_FILE = 'G&L_Expanded_2026.xlsx';
export const GL_2025_FILE = 'G&L_Expanded_2025.xlsx';

// ESPP sheet. Columns: 0 Record Type, 1 Symbol, 2 Purchase Date, 3 Purchase Price, 4 Purchase Date FMV,
// 5 Purchased Qty., 6 Tax Collection Shares, 7 Net Shares, 8 Event Type, 9 Date, 10 Qty
export const esppHeader: BuilderCell[] = [
  'Record Type',
  'Symbol',
  'Purchase Date',
  'Purchase Price',
  'Purchase Date FMV',
  'Purchased Qty.',
  'Tax Collection Shares',
  'Net Shares',
  'Event Type',
  'Date',
  'Qty',
];

export const esppSheet: BuilderSheet = {
  name: 'ESPP',
  rows: [
    esppHeader,
    ['Purchase', 'ACME', '31-JAN-2025', '$80.00', '$100.00', n('10'), n('0'), n('10')],
    ['Event', null, null, null, null, null, null, null, 'PURCHASE', '01/31/2025', n('10')],
    ['Event', null, null, null, null, null, null, null, 'SELL', '03/02/2026', n('4')],
    ['Totals', null, null, null, null, n('10')],
  ],
};

// Restricted Stock sheet. Columns: 0 Record Type, 1 Symbol, 2 Grant Number, 3 Granted Qty., 4 Vested Qty.,
// 5 Vest Period, 6 Vest Date, 7 Granted Qty., 8 Vested Qty., 9 Released Qty, 10 Tax Description, 11 Taxable Gain,
// 12 Event Type, 13 Date, 14 Qty. or Amount
export const restrictedHeader: BuilderCell[] = [
  'Record Type',
  'Symbol',
  'Grant Number',
  'Granted Qty.',
  'Vested Qty.',
  'Vest Period',
  'Vest Date',
  'Granted Qty.',
  'Vested Qty.',
  'Released Qty',
  'Tax Description',
  'Taxable Gain',
  'Event Type',
  'Date',
  'Qty. or Amount',
];

export const restrictedSheet: BuilderSheet = {
  name: 'Restricted Stock',
  rows: [
    restrictedHeader,
    ['Grant', 'ACME', 'G-100', n('100'), n('40')],
    ['Vest Schedule', null, 'G-100', null, null, n('1'), '06/01/2024', n('20'), n('20'), n('20')],
    ['Tax Withholding', null, 'G-100', null, null, n('1'), null, null, null, null, 'United States', n('0')],
    ['Tax Withholding', null, 'G-100', null, null, n('1'), null, null, null, null, 'Bulgaria', n('1800.00')],
    ['Vest Schedule', null, 'G-100', null, null, n('2'), '12/01/2024', n('20'), n('20'), n('20')],
    ['Tax Withholding', null, 'G-100', null, null, n('2'), null, null, null, null, 'United States', n('0')],
    [
      'Event',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      'Shares granted',
      '01/01/2024',
    ],
    [
      'Event',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      'Shares sold',
      '09/15/2025',
      n('5'),
    ],
    [
      'Event',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      'Shares sold',
      '05/04/2026',
      n('6'),
    ],
    ['Totals'],
  ],
};

// Shares outside the plans. Columns: 0 Record Type, 1 Symbol, 2 Acquisition Date, 3 Quantity
export const otherSheet: BuilderSheet = {
  name: 'Other Stock Plan Shares',
  rows: [
    ['Record Type', 'Symbol', 'Acquisition Date', 'Quantity'],
    ['Acquisition', 'ACME', '01-MAR-2024', n('3')],
  ],
};

export const benefitHistorySheets: BuilderSheet[] = [esppSheet, restrictedSheet, otherSheet];

// Gains & Losses Expanded. Columns: 0 Record Type, 1 Symbol, 2 Plan Type, 3 Quantity, 4 Date Acquired,
// 5 Date Sold, 6 Total Proceeds, 7 Adjusted Cost Basis, 8 Grant Number, 9 Vest Date, 10 Vest Date FMV
export const glHeader: BuilderCell[] = [
  'Record Type',
  'Symbol',
  'Plan Type',
  'Quantity',
  'Date Acquired',
  'Date Sold',
  'Total Proceeds',
  'Adjusted Cost Basis',
  'Grant Number',
  'Vest Date',
  'Vest Date FMV',
];

export const gl2026Sheet: BuilderSheet = {
  name: 'G&L_Expanded',
  rows: [
    glHeader,
    ['Sell', 'ACME', 'ESPP', n('4'), '01/31/2025', '03/02/2026', '$520.00', n('999.99')],
    ['Sell', 'ACME', 'RS', n('6'), '06/01/2024', '05/04/2026', '$690.00', n('999.99'), 'G-100', '06/01/2024'],
    ['Summary', null, null, n('10')],
  ],
};

export const gl2025Sheet: BuilderSheet = {
  name: 'G&L_Expanded',
  rows: [
    glHeader,
    [
      'Sell',
      'ACME',
      'RS',
      n('5'),
      '12/01/2024',
      '09/15/2025',
      n('480.00'),
      n('999.99'),
      'G-100',
      '12/01/2024',
      n('95.5'),
    ],
  ],
};

// The collapsed export has no vest-day price.
export const glCollapsedSheet: BuilderSheet = {
  name: 'G&L_Collapsed',
  rows: [
    ['Record Type', 'Symbol', 'Plan Type', 'Quantity', 'Date Sold', 'Total Proceeds'],
    ['Sell', 'ACME', 'ESPP', n('4'), '03/02/2026', n('520.00')],
  ],
};

export const benefitHistoryBytes = (sheets: BuilderSheet[] = benefitHistorySheets): Uint8Array =>
  buildXlsx(sheets);
export const gl2026Bytes = (sheet: BuilderSheet = gl2026Sheet): Uint8Array => buildXlsx([sheet]);
export const gl2025Bytes = (sheet: BuilderSheet = gl2025Sheet): Uint8Array => buildXlsx([sheet]);

/** A copy of a sheet with its rows changed. */
export function withRows(
  sheet: BuilderSheet,
  change: (rows: BuilderCell[][]) => BuilderCell[][],
): BuilderSheet {
  return { ...sheet, rows: change(sheet.rows.map((row) => [...row])) };
}
