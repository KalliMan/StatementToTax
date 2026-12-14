import { dec } from '../../core/decimal';
import type { Issue } from '../../core/issues';
import { parseAmount, parseQuantity } from '../shared/amounts';
import { parseDayMonYear, parseUsDate } from '../shared/dates';
import { findColumns } from '../shared/headers';
import type { ColumnSpec } from '../shared/headers';
import { rowIssue } from '../shared/issues';
import type { XlsxSheet } from '../shared/xlsx';
import { BROKER, cellAt, headerMismatchIssue, headerOf, isValue, sheetSource } from './common';

interface Where {
  fileName: string;
  sheet: string;
  source: string; // file · sheet
  row: number;
}

export interface EsppPurchase extends Where {
  symbol: string;
  date: string; // YYYY-MM-DD
  quantity: string; // shares kept: purchased minus tax collection shares
  fmv: string; // Purchase Date FMV, USD
}

export interface Vest extends Where {
  symbol: string;
  grant: string;
  period: string;
  date: string; // YYYY-MM-DD
  released: string; // above 0
  vested: string; // Vested Qty. of the vest schedule, the divisor of the taxable gain
}

/** A Tax Withholding row with a taxable gain above 0. */
export interface TaxGain {
  grant: string;
  period: string;
  gain: string;
  row: number;
}

export interface HistorySale extends Where {
  symbol: string;
  date: string; // YYYY-MM-DD
  quantity: string;
}

/** A row of the sheet for shares that did not come from a stock plan (for example the VMware exchange). */
export interface OtherShares extends Where {
  symbol: string;
  date: string;
  quantity: string;
}

export interface BenefitHistoryData {
  purchases: EsppPurchase[];
  vests: Vest[];
  taxGains: TaxGain[];
  sales: HistorySale[];
  otherShares: OtherShares[];
  ignoredSheets: string[]; // sheets with a header that is not recognised
  skipped: number; // rows before the start date, left out without any other check
  issues: Issue[];
  rowCount: number;
}

export function isEsppHeader(header: readonly string[]): boolean {
  return header.includes('Record Type') && header.includes('Purchase Date FMV');
}

export function isRestrictedStockHeader(header: readonly string[]): boolean {
  return ['Record Type', 'Vest Date', 'Taxable Gain'].every((c) => header.includes(c));
}

const ESPP_COLUMNS = {
  record: ['Record Type'],
  symbol: ['Symbol'],
  purchaseDate: ['Purchase Date'],
  fmv: ['Purchase Date FMV'],
  purchased: ['Purchased Qty.'],
  taxShares: ['Tax Collection Shares'],
  net: ['Net Shares'],
  eventType: ['Event Type'],
  eventDate: ['Date'],
  eventQty: ['Qty'],
} satisfies Record<string, ColumnSpec>;

// The second occurrence of the repeated names is the vest schedule's: the first one is the grant's.
const RESTRICTED_COLUMNS = {
  record: ['Record Type'],
  symbol: ['Symbol'],
  grant: ['Grant Number'],
  period: ['Vest Period'],
  vestDate: ['Vest Date'],
  vested: ['Vested Qty.', 2],
  released: ['Released Qty'],
  gain: ['Taxable Gain'],
  eventType: ['Event Type'],
  eventDate: ['Date'],
  eventQty: ['Qty. or Amount'],
} satisfies Record<string, ColumnSpec>;

// The header of the sheet of shares outside the plans is not documented: the first name found in each list is used.
const OTHER_SHARES_COLUMNS = {
  symbol: ['Symbol'],
  date: ['Acquisition Date', 'Date Acquired', 'Date'],
  quantity: ['Quantity', 'Qty.', 'Qty'],
} as const;

function otherSharesColumns(
  header: readonly string[],
): { record: number; symbol: number; date: number; quantity: number } | null {
  const record = header.indexOf('Record Type');
  const pick = (names: readonly string[]): number => {
    for (const name of names) {
      const index = header.indexOf(name);
      if (index >= 0) return index;
    }
    return -1;
  };
  const symbol = pick(OTHER_SHARES_COLUMNS.symbol);
  const date = pick(OTHER_SHARES_COLUMNS.date);
  const quantity = pick(OTHER_SHARES_COLUMNS.quantity);
  return record < 0 || symbol < 0 || date < 0 || quantity < 0 ? null : { record, symbol, date, quantity };
}

const IGNORED_RESTRICTED_EVENTS = ['Shares vested', 'Shares released', 'Shares granted', 'Shares canceled'];

/** Parses every sheet of one Benefit History file. */
export function parseBenefitHistory(
  fileName: string,
  sheets: XlsxSheet[],
  startDate?: string,
): BenefitHistoryData {
  const data: BenefitHistoryData = {
    purchases: [],
    vests: [],
    taxGains: [],
    sales: [],
    otherShares: [],
    ignoredSheets: [],
    skipped: 0,
    issues: [],
    rowCount: 0,
  };
  for (const sheet of sheets) {
    const header = headerOf(sheet);
    if (header === null) continue;
    if (isEsppHeader(header.cells)) parseEspp(fileName, sheet, header, data, startDate);
    else if (isRestrictedStockHeader(header.cells))
      parseRestrictedStock(fileName, sheet, header, data, startDate);
    else if (header.cells.includes('Record Type') && otherSharesColumns(header.cells) !== null) {
      parseOtherShares(fileName, sheet, header, data, startDate);
    } else data.ignoredSheets.push(sheet.name);
  }
  return data;
}

type Header = { row: number; cells: string[] };

/** True when the row's own date is before the start date: the row is left out, with no other check. */
function beforeStart(date: string | null, startDate: string | undefined): boolean {
  return startDate !== undefined && date !== null && date < startDate;
}

function parseEspp(
  fileName: string,
  sheet: XlsxSheet,
  header: Header,
  data: BenefitHistoryData,
  startDate?: string,
): void {
  const source = sheetSource(fileName, sheet.name);
  const found = findColumns(header.cells, ESPP_COLUMNS);
  if ('missing' in found) {
    data.issues.push(headerMismatchIssue(source, header.row, found.missing));
    return;
  }
  const c = found.columns;
  const dataRows = sheet.rows.slice(1);
  data.rowCount += dataRows.length;

  let symbol: string | null = null; // the symbol of the Purchase row above
  for (const r of dataRows) {
    const cell = (index: number): string => cellAt(r.cells, index);
    const where: Where = { fileName, sheet: sheet.name, source, row: r.row };
    const invalid = (column: string, value: string): void => {
      data.issues.push(rowIssue(BROKER, 'invalid-value', source, r.row, { column, value }));
    };
    const type = cell(c.record);
    if (isValue(type, 'Totals')) continue;

    if (isValue(type, 'Purchase')) {
      symbol = cell(c.symbol); // the sales below this row belong to it, even when the purchase is skipped
      const dateText = cell(c.purchaseDate);
      const date = parseDayMonYear(dateText);
      if (beforeStart(date, startDate)) {
        data.skipped++;
        continue;
      }
      if (symbol === '') {
        invalid('Symbol', symbol);
        continue;
      }
      if (date === null) {
        invalid('Purchase Date', dateText);
        continue;
      }
      const purchasedText = cell(c.purchased);
      const taxText = cell(c.taxShares) === '' ? '0' : cell(c.taxShares);
      const netText = cell(c.net);
      const purchased = parseQuantity(purchasedText);
      const tax = parseQuantity(taxText);
      const net = parseQuantity(netText);
      if (purchased === null) {
        invalid('Purchased Qty.', purchasedText);
        continue;
      }
      if (tax === null) {
        invalid('Tax Collection Shares', taxText);
        continue;
      }
      if (net === null || !dec(purchased).minus(dec(tax)).equals(dec(net))) {
        invalid('Net Shares', netText);
        continue;
      }
      const fmvText = cell(c.fmv);
      const fmv = parseAmount(fmvText, 'USD');
      if (fmv === null || !dec(fmv).greaterThan(0)) {
        invalid('Purchase Date FMV', fmvText);
        continue;
      }
      if (!dec(net).greaterThan(0)) continue; // every share went to tax collection: nothing was acquired
      data.purchases.push({ ...where, symbol, date, quantity: net, fmv });
    } else if (isValue(type, 'Event')) {
      const eventType = cell(c.eventType);
      if (isValue(eventType, 'PURCHASE')) continue; // repeats the Purchase row
      if (!isValue(eventType, 'SELL')) {
        data.issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: eventType || '-' }));
        continue;
      }
      const sale = readSale(c.eventDate, c.eventQty, 'Date', 'Qty', cell, invalid, startDate);
      if (sale === 'skipped') {
        data.skipped++;
        continue;
      }
      if (sale === null) continue;
      if (symbol === null || symbol === '') {
        invalid('Record Type', type);
        continue;
      }
      data.sales.push({ ...where, symbol, ...sale });
    } else {
      data.issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: type || '-' }));
    }
  }
}

/** The date and quantity of a sale event, or null after reporting the invalid cell. */
function readSale(
  dateColumn: number,
  quantityColumn: number,
  dateName: string,
  quantityName: string,
  cell: (index: number) => string,
  invalid: (column: string, value: string) => void,
  startDate?: string,
): { date: string; quantity: string } | 'skipped' | null {
  const dateText = cell(dateColumn);
  const date = parseUsDate(dateText);
  if (date === null) {
    invalid(dateName, dateText);
    return null;
  }
  if (beforeStart(date, startDate)) return 'skipped';
  const quantityText = cell(quantityColumn);
  const quantity = parseQuantity(quantityText);
  if (quantity === null || !dec(quantity).greaterThan(0)) {
    invalid(quantityName, quantityText);
    return null;
  }
  return { date, quantity };
}

function parseRestrictedStock(
  fileName: string,
  sheet: XlsxSheet,
  header: Header,
  data: BenefitHistoryData,
  startDate?: string,
): void {
  const source = sheetSource(fileName, sheet.name);
  const found = findColumns(header.cells, RESTRICTED_COLUMNS);
  if ('missing' in found) {
    data.issues.push(headerMismatchIssue(source, header.row, found.missing));
    return;
  }
  const c = found.columns;
  const dataRows = sheet.rows.slice(1);
  data.rowCount += dataRows.length;

  // The symbol of a grant is on its Grant row; the other rows only name the grant.
  const symbols = new Map<string, string>();
  for (const r of dataRows) {
    if (isValue(cellAt(r.cells, c.record), 'Grant')) {
      symbols.set(cellAt(r.cells, c.grant), cellAt(r.cells, c.symbol));
    }
  }

  let grant = ''; // the grant of the Grant row above, for rows that leave the number empty
  let period = ''; // the vest period of the Vest Schedule row above, likewise
  for (const r of dataRows) {
    const cell = (index: number): string => cellAt(r.cells, index);
    const where: Where = { fileName, sheet: sheet.name, source, row: r.row };
    const invalid = (column: string, value: string): void => {
      data.issues.push(rowIssue(BROKER, 'invalid-value', source, r.row, { column, value }));
    };
    const type = cell(c.record);
    if (isValue(type, 'Totals')) continue;

    if (isValue(type, 'Grant')) {
      grant = cell(c.grant);
      period = '';
      if (grant === '') invalid('Grant Number', grant);
      continue;
    }

    const rowGrant = cell(c.grant) === '' ? grant : cell(c.grant);
    if (isValue(type, 'Vest Schedule')) {
      period = cell(c.period);
      if (beforeStart(parseUsDate(cell(c.vestDate)), startDate)) {
        data.skipped++;
        continue;
      }
      const symbol = symbols.get(rowGrant);
      if (symbol === undefined || symbol === '') {
        invalid('Grant Number', rowGrant);
        continue;
      }
      if (period === '') {
        invalid('Vest Period', period);
        continue;
      }
      const releasedText = cell(c.released) === '' ? '0' : cell(c.released);
      const vestedText = cell(c.vested) === '' ? '0' : cell(c.vested);
      const released = parseQuantity(releasedText);
      const vested = parseQuantity(vestedText);
      if (vested === null) {
        invalid('Vested Qty.', vestedText);
        continue;
      }
      if (released === null || dec(released).greaterThan(dec(vested))) {
        invalid('Released Qty', releasedText);
        continue;
      }
      if (dec(released).isZero()) continue; // cancelled or not released yet: no shares
      const dateText = cell(c.vestDate);
      const date = parseUsDate(dateText);
      if (date === null) {
        invalid('Vest Date', dateText);
        continue;
      }
      data.vests.push({ ...where, symbol, grant: rowGrant, period, date, released, vested });
    } else if (isValue(type, 'Tax Withholding')) {
      const gainText = cell(c.gain);
      if (gainText === '') continue;
      const gain = parseAmount(gainText, 'USD');
      if (gain === null || gain.startsWith('-')) {
        invalid('Taxable Gain', gainText);
        continue;
      }
      const rowPeriod = cell(c.period) === '' ? period : cell(c.period);
      if (dec(gain).greaterThan(0))
        data.taxGains.push({ grant: rowGrant, period: rowPeriod, gain, row: r.row });
    } else if (isValue(type, 'Event')) {
      const eventType = cell(c.eventType);
      if (IGNORED_RESTRICTED_EVENTS.some((ignored) => isValue(eventType, ignored))) continue;
      if (!isValue(eventType, 'Shares sold')) {
        data.issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: eventType || '-' }));
        continue;
      }
      const sale = readSale(c.eventDate, c.eventQty, 'Date', 'Qty. or Amount', cell, invalid, startDate);
      if (sale === 'skipped') {
        data.skipped++;
        continue;
      }
      if (sale === null) continue;
      const symbol = symbols.get(rowGrant);
      if (symbol === undefined || symbol === '') {
        invalid('Grant Number', rowGrant);
        continue;
      }
      data.sales.push({ ...where, symbol, ...sale });
    } else {
      data.issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: type || '-' }));
    }
  }
}

function parseOtherShares(
  fileName: string,
  sheet: XlsxSheet,
  header: Header,
  data: BenefitHistoryData,
  startDate?: string,
): void {
  const source = sheetSource(fileName, sheet.name);
  const c = otherSharesColumns(header.cells);
  if (c === null) return;
  const dataRows = sheet.rows.slice(1);
  data.rowCount += dataRows.length;
  for (const r of dataRows) {
    const cell = (index: number): string => cellAt(r.cells, index);
    const type = cell(c.record);
    if (isValue(type, 'Totals')) continue;
    if (!isValue(type, 'Acquisition')) {
      data.issues.push(rowIssue(BROKER, 'unknown-row-type', source, r.row, { type: type || '-' }));
      continue;
    }
    // Only a warning is made, so the text is shown as it is when it does not parse.
    const dateText = cell(c.date);
    if (beforeStart(parseDayMonYear(dateText) ?? parseUsDate(dateText), startDate)) {
      data.skipped++;
      continue;
    }
    data.otherShares.push({
      fileName,
      sheet: sheet.name,
      source,
      row: r.row,
      symbol: cell(c.symbol),
      date: parseDayMonYear(dateText) ?? parseUsDate(dateText) ?? dateText,
      quantity: cell(c.quantity),
    });
  }
}
