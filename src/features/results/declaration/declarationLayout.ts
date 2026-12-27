import { Dec, dec, fmt2, round2 } from '../../../core/decimal';
import type { Messages } from '../../../i18n/bg';
import type { OkCalcResult, ResultBlock, ResultSection, FieldLabelKey } from '../../../lib/resultSections';

/** A dotted path into m.declaration, e.g. 'app5.row4' (resolved by declText). */
export type DeclTextKey = string;

export type DeclCell =
  | { kind: 'field'; fieldId: string } // copyable; id from buildSections
  | { kind: 'computed'; value: string } // decimal string, 2 dp; shown, not copied
  | { kind: 'fixed'; text: string; note?: string } // printed on the form: row numbers, '508'; `note` is ours
  | { kind: 'label'; textKey: DeclTextKey; span: number } // row text that spans `span` columns
  | { kind: 'blank' }; // empty on the form

export interface DeclColumn {
  number: string; // the form's column number shown under the heading: '1'..'12', or '' for №
  labelKey: DeclTextKey;
}

export interface DeclRow {
  id: string;
  cells: DeclCell[]; // cells' spans add up to columns.length
  variant?: 'total'; // bold row (app5 rows 4-7, app8 Part III total)
}

export interface DeclTable {
  id: 'app3p1' | 'app5t2' | 'app6p1' | 'app8p1' | 'app8p3' | 'app9p2';
  titleKeys: DeclTextKey[]; // e.g. ['app5.part1', 'app5.table2']
  groupHeader?: { labelKey: DeclTextKey; fromColumn: number; span: number }; // app8p1 'Обща цена...' over c5-c6
  columns: DeclColumn[];
  rows: DeclRow[];
  footnoteKeys: DeclTextKey[]; // e.g. ['euroNote'] or ['app8.proofNote']
}

export interface DeclPage {
  id: 'app3' | 'app5' | 'app6' | 'app8' | 'app9';
  formNumber: '2031' | '2051' | '2061' | '2081' | '2091';
  appendixNumber: '3' | '5' | '6' | '8' | '9';
  titleKey: DeclTextKey;
  subtitleKey: DeclTextKey;
  noteKey?: DeclTextKey; // app8: 'app8.notInBase'
  tables: DeclTable[];
}

/** Resolves a dotted key such as 'app5.cols.c3' in m.declaration; throws on an unknown key. */
export function declText(m: Messages, key: DeclTextKey): string {
  let node: unknown = m.declaration;
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(part in node)) {
      throw new Error(`Unknown declaration text key: ${key}`);
    }
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node !== 'string') throw new Error(`Declaration text key is not a text: ${key}`);
  return node;
}

const fixed = (text: string): DeclCell => ({ kind: 'fixed', text });
const blank = (): DeclCell => ({ kind: 'blank' });
const computed = (value: Dec): DeclCell => ({ kind: 'computed', value: fmt2(value) });
const label = (textKey: DeclTextKey, span: number): DeclCell => ({ kind: 'label', textKey, span });

/** The id of the field of a block that has this label key; throws if the block lacks it. */
function fieldCell(block: ResultBlock, labelKey: FieldLabelKey): DeclCell {
  const field = block.fields.find((f) => f.labelKey === labelKey);
  if (!field) throw new Error(`Block ${block.id} has no field ${labelKey}`);
  return { kind: 'field', fieldId: field.id };
}

const numberedColumns = (labelPrefix: string, count: number): DeclColumn[] =>
  Array.from({ length: count }, (_unused, index) => ({
    number: String(index + 1),
    labelKey: `${labelPrefix}c${index + 1}`,
  }));

/** Rows 4 to 7 of Appendix 5, Table 2, as the NAP portal works them out. One computation for the table and the pictures. */
export function table2Totals(result: OkCalcResult): {
  profit: Dec;
  loss: Dec;
  row5: Dec;
  row6: Dec;
  row7: Dec;
} {
  // Rows 4 to 7 add the rows 508 and 5082 together: one tax base for shares and crypto.
  const profit = dec(result.appendix5.profit.value).plus(dec(result.appendix5Crypto.profit.value));
  const loss = dec(result.appendix5.loss.value).plus(dec(result.appendix5Crypto.loss.value));
  const row5 = Dec.max(profit.minus(loss), new Dec(0));
  const row6 = round2(row5.times('0.10'));
  const row7 = row5.minus(row6);
  return { profit, loss, row5, row6, row7 };
}

/** The four amount cells of a code row: the copyable fields, or blanks when that row has no sales. */
function app5RowCells(block: ResultBlock | undefined): DeclCell[] {
  if (!block) return [blank(), blank(), blank(), blank()];
  return [
    fieldCell(block, 'salePrice'),
    fieldCell(block, 'acquisitionCost'),
    fieldCell(block, 'profit'),
    fieldCell(block, 'loss'),
  ];
}

function app5Table(result: OkCalcResult, section: ResultSection): DeclTable {
  const shareBlock = section.blocks.find((b) => b.id === 'app5');
  const cryptoBlock = section.blocks.find((b) => b.id === 'app5c');
  if (!shareBlock && !cryptoBlock) throw new Error('Appendix 5 has no row');
  const { profit, loss, row5, row6, row7 } = table2Totals(result);
  return {
    id: 'app5t2',
    titleKeys: ['app5.part1', 'app5.table2'],
    columns: [
      { number: '1', labelKey: 'app5.cols.n' },
      { number: '2', labelKey: 'app5.cols.code' },
      { number: '3', labelKey: 'app5.cols.c3' },
      { number: '4', labelKey: 'app5.cols.c4' },
      { number: '5', labelKey: 'app5.cols.c5' },
      { number: '6', labelKey: 'app5.cols.c6' },
    ],
    rows: [
      {
        id: 'row1',
        cells: [fixed('1'), fixed('508'), ...app5RowCells(shareBlock)],
      },
      { id: 'row2', cells: [fixed('2'), fixed('5082'), ...app5RowCells(cryptoBlock)] },
      { id: 'row3', cells: [fixed('3'), fixed('509'), blank(), blank(), blank(), blank()] },
      {
        id: 'row4',
        variant: 'total',
        cells: [fixed('4'), label('app5.row4', 3), computed(profit), computed(loss)],
      },
      { id: 'row5', variant: 'total', cells: [fixed('5'), label('app5.row5', 4), computed(row5)] },
      { id: 'row6', variant: 'total', cells: [fixed('6'), label('app5.row6', 4), computed(row6)] },
      { id: 'row7', variant: 'total', cells: [fixed('7'), label('app5.row7', 4), computed(row7)] },
    ],
    footnoteKeys: ['euroNote'],
  };
}

/**
 * Appendix 3, Part I: three pairs of columns (code, amount) by the share of flat expenses: 60% in 3 and 4, 40% in 5
 * and 6, 25% in 7 and 8. Row 1 has a line per code; rows 3 to 5 have one amount per pair. Rows 2 and 7 to 10 are left
 * blank: they are not calculated.
 */
// CHECK WITH NAP PORTAL (Jan 2027): the layout of Appendix 3 was taken from the form for 2019.
function app3Table(result: OkCalcResult, section: ResultSection): DeclTable {
  const codesOf = (id: string): string[] =>
    result.appendix3.find((group) => group.id === id)?.codes.map((c) => c.code) ?? [];
  const pairs = [[], codesOf('40'), codesOf('25')];
  const has = (code: string): boolean => pairs.some((codes) => codes.includes(code));
  const cellOf = (blockId: string, labelKey: FieldLabelKey): DeclCell => {
    const block = section.blocks.find((b) => b.id === blockId);
    return block ? fieldCell(block, labelKey) : blank();
  };
  const blanks = (): DeclCell[] => Array.from({ length: 6 }, blank);
  const row = (n: number, textKey: DeclTextKey, cells: DeclCell[]): DeclRow => ({
    id: `row${n}`,
    cells: [fixed(String(n)), label(textKey, 1), ...cells],
  });
  // Row 1: as many lines as the pair with the most codes.
  const lines = Math.max(...pairs.map((codes) => codes.length));
  const row1: DeclRow[] = Array.from({ length: lines }, (_unused, index) => ({
    id: index === 0 ? 'row1' : `row1.${index + 1}`,
    cells: [
      ...(index === 0 ? [fixed('1'), label('app3.row1', 1)] : [blank(), blank()]),
      ...pairs.flatMap((codes) => {
        const code = codes[index];
        return code ? [fixed(code), cellOf(`app3.${code}`, 'app3Gross')] : [blank(), blank()];
      }),
    ],
  }));
  const perGroup = (labelKey: FieldLabelKey): DeclCell[] =>
    ['60', '40', '25'].flatMap((id) => [blank(), cellOf(`app3.${id}`, labelKey)]);
  const total = section.blocks.find((b) => b.id === 'app3.total');
  if (!total) throw new Error('Appendix 3 has no total');

  return {
    id: 'app3p1',
    titleKeys: ['app3.part1'],
    columns: [
      { number: '1', labelKey: 'app3.cols.n' },
      { number: '2', labelKey: 'app3.cols.row' },
      { number: '3', labelKey: 'app3.cols.code60' },
      { number: '4', labelKey: 'app3.cols.amount60' },
      { number: '5', labelKey: 'app3.cols.code40' },
      { number: '6', labelKey: 'app3.cols.amount40' },
      { number: '7', labelKey: 'app3.cols.code25' },
      { number: '8', labelKey: 'app3.cols.amount25' },
    ],
    rows: [
      ...row1,
      row(2, 'app3.row2', blanks()),
      row(3, 'app3.row3', perGroup('app3Base')),
      row(4, 'app3.row4', perGroup('app3Expenses')),
      row(5, 'app3.row5', perGroup('app3Taxable')),
      {
        id: 'row6',
        variant: 'total',
        cells: [fixed('6'), label('app3.row6', 6), fieldCell(total, 'app3Total')],
      },
      ...[7, 8, 9, 10].map((n) => row(n, 'app3.rowNotCalculated', blanks())),
    ],
    footnoteKeys: ['app3.note', ...(has('304') || has('307') ? ['app3.partIII'] : [])],
  };
}

/** Appendix 6, Part I: a row per code with its gross amount (no expenses): 603 interest, 606 payouts for ads. */
// CHECK WITH NAP PORTAL (Jan 2027): the layout of Appendix 6 was taken from secondary sources, not the official form.
function app6Table(section: ResultSection): DeclTable {
  const interest = section.blocks.find((b) => b.id === 'app6');
  const other = section.blocks.find((b) => b.id === 'app6.606');
  const filled = [
    ...(interest ? [{ code: '603', cell: fieldCell(interest, 'interestGross') }] : []),
    ...(other ? [{ code: '606', cell: fieldCell(other, 'otherGross') }] : []),
  ];
  if (filled.length === 0) throw new Error('Appendix 6 has no row');
  return {
    id: 'app6p1',
    titleKeys: [other ? 'app6.part1Other' : 'app6.part1'],
    columns: [
      { number: '', labelKey: 'app6.cols.n' },
      { number: '1', labelKey: 'app6.cols.c1' },
      { number: '2', labelKey: 'app6.cols.c2' },
    ],
    rows: filled.map(({ code, cell }, index) => ({
      id: `row${index + 1}`,
      cells: [fixed(String(index + 1)), fixed(code), cell],
    })),
    footnoteKeys: ['euroNote', ...(interest ? ['app6.note'] : []), ...(other ? ['app6.noteOther'] : [])],
  };
}

function app8Part1Table(result: OkCalcResult, section: ResultSection): DeclTable {
  return {
    id: 'app8p1',
    titleKeys: ['app8.part1'],
    groupHeader: { labelKey: 'app8.part1Cols.cost', fromColumn: 5, span: 2 },
    columns: [
      { number: '', labelKey: 'app8.part1Cols.n' },
      { number: '1', labelKey: 'app8.part1Cols.c1' },
      { number: '2', labelKey: 'app8.part1Cols.c2' },
      { number: '3', labelKey: 'app8.part1Cols.c3' },
      { number: '4', labelKey: 'app8.part1Cols.c4' },
      { number: '5', labelKey: 'app8.part1Cols.c5' },
      { number: '6', labelKey: 'app8.part1Cols.c6' },
    ],
    rows: section.blocks.map((block, index) => ({
      id: block.id,
      cells: [
        // The form has no column for the ticker; it sits under the row number so the rows can be told apart.
        { kind: 'fixed', text: String(index + 1), note: result.appendix8Part1[index]?.instrument.symbol },
        fieldCell(block, 'kind'),
        fieldCell(block, 'country'),
        fieldCell(block, 'quantity'),
        fieldCell(block, 'acquisitionDate'),
        fieldCell(block, 'costOriginal'),
        fieldCell(block, 'costEur'),
      ],
    })),
    footnoteKeys: ['euroNote'],
  };
}

function app8Part3Table(result: OkCalcResult, section: ResultSection): DeclTable {
  const totalDue = result.appendix8Part3.reduce((sum, row) => sum.plus(dec(row.taxDue)), new Dec(0));
  return {
    id: 'app8p3',
    titleKeys: ['app8.part3'],
    columns: numberedColumns('app8.part3Cols.', 12),
    rows: [
      ...section.blocks.map((block, index): DeclRow => ({
        id: block.id,
        cells: [
          fixed(String(index + 1)),
          fieldCell(block, 'payer'),
          fieldCell(block, 'country'),
          fieldCell(block, 'incomeCode'),
          fieldCell(block, 'methodCode'),
          fieldCell(block, 'gross'),
          blank(),
          blank(),
          fieldCell(block, 'foreignTax'),
          fieldCell(block, 'bgTax'),
          fieldCell(block, 'allowedCredit'),
          fieldCell(block, 'taxDue'),
        ],
      })),
      { id: 'total', variant: 'total', cells: [label('app8.part3Total', 11), computed(totalDue)] },
    ],
    footnoteKeys: ['app8.proofNote'],
  };
}

/** Appendix 9, Part II: one row per payer country; column 7 is gross minus the (blank) expenses. */
// CHECK WITH NAP PORTAL (Jan 2027): the layout of Appendix 9 was taken from secondary sources, not the official form.
function app9Part2Table(result: OkCalcResult, section: ResultSection): DeclTable {
  const totalCredit = result.appendix9Part2.reduce(
    (sum, row) => sum.plus(dec(row.allowedCredit)),
    new Dec(0),
  );
  return {
    id: 'app9p2',
    titleKeys: ['app9.part2'],
    columns: numberedColumns('app9.part2Cols.', 10),
    rows: [
      ...section.blocks.map((block, index): DeclRow => {
        const row = result.appendix9Part2[index];
        return {
          id: block.id,
          cells: [
            fixed(String(index + 1)),
            fieldCell(block, 'country'),
            fieldCell(block, 'incomeCode'),
            fieldCell(block, 'methodCode'),
            fieldCell(block, 'gross'),
            blank(),
            computed(dec(row?.gross ?? '0')),
            fieldCell(block, 'foreignTax'),
            fieldCell(block, 'bgTax'),
            fieldCell(block, 'allowedCredit'),
          ],
        };
      }),
      { id: 'total', variant: 'total', cells: [label('app9.part2Total', 9), computed(totalCredit)] },
    ],
    footnoteKeys: ['euroNote', 'app9.proofNote'],
  };
}

/** The pages of the return the user needs, built from the visible sections. Pure. */
export function buildDeclaration(result: OkCalcResult, sections: ResultSection[]): DeclPage[] {
  const pages: DeclPage[] = [];
  const app3 = sections.find((s) => s.id === 'app3');
  if (app3) {
    pages.push({
      id: 'app3',
      formNumber: '2031',
      appendixNumber: '3',
      titleKey: 'app3.title',
      subtitleKey: 'app3.subtitle',
      tables: [app3Table(result, app3)],
    });
  }

  const app5 = sections.find((s) => s.id === 'app5');
  if (app5) {
    pages.push({
      id: 'app5',
      formNumber: '2051',
      appendixNumber: '5',
      titleKey: 'app5.title',
      subtitleKey: 'app5.subtitle',
      tables: [app5Table(result, app5)],
    });
  }

  const app6 = sections.find((s) => s.id === 'app6');
  if (app6) {
    pages.push({
      id: 'app6',
      formNumber: '2061',
      appendixNumber: '6',
      titleKey: 'app6.title',
      subtitleKey: 'app6.subtitle',
      tables: [app6Table(app6)],
    });
  }

  const part1 = sections.find((s) => s.id === 'app8p1');
  const part3 = sections.find((s) => s.id === 'app8p3');
  const tables: DeclTable[] = [];
  if (part1) tables.push(app8Part1Table(result, part1));
  if (part3) tables.push(app8Part3Table(result, part3));
  if (tables.length > 0) {
    pages.push({
      id: 'app8',
      formNumber: '2081',
      appendixNumber: '8',
      titleKey: 'app8.title',
      subtitleKey: 'app8.subtitle',
      noteKey: 'app8.notInBase',
      tables,
    });
  }
  const app9 = sections.find((s) => s.id === 'app9p2');
  if (app9) {
    pages.push({
      id: 'app9',
      formNumber: '2091',
      appendixNumber: '9',
      titleKey: 'app9.title',
      subtitleKey: 'app9.subtitle',
      tables: [app9Part2Table(result, app9)],
    });
  }
  return pages;
}
