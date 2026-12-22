import { beforeAll, describe, expect, it } from 'vitest';
import { Dec, dec, fmt2 } from '../../../core/decimal';
import { bg } from '../../../i18n/bg';
import { en } from '../../../i18n/en';
import { fixtureResult, fixtureResultWithInterest } from '../fixtureResult';
import { buildSections, visibleSections, type OkCalcResult } from '../../../lib/resultSections';
import {
  buildDeclaration,
  declText,
  type DeclCell,
  type DeclPage,
  type DeclTable,
} from './declarationLayout';

let result: OkCalcResult;
let withInterest: OkCalcResult;

const pagesOf = (r: OkCalcResult): DeclPage[] => buildDeclaration(r, visibleSections(r, buildSections(r)));
const tableOf = (pages: DeclPage[], id: DeclTable['id']): DeclTable => {
  const table = pages.flatMap((p) => p.tables).find((t) => t.id === id);
  if (!table) throw new Error(`no table ${id}`);
  return table;
};
const spanOf = (cell: DeclCell): number => (cell.kind === 'label' ? cell.span : 1);
const cellsOf = (table: DeclTable, rowId: string): DeclCell[] =>
  table.rows.find((r) => r.id === rowId)?.cells ?? [];

beforeAll(async () => {
  result = await fixtureResult();
  withInterest = await fixtureResultWithInterest();
});

describe('buildDeclaration, interest pages', () => {
  it('puts the pages in the order 5, 6, 8, 9', () => {
    const pages = pagesOf(withInterest);
    expect(pages.map((p) => p.id)).toEqual(['app5', 'app6', 'app8', 'app9']);
    expect(pages.map((p) => p.formNumber)).toEqual(['2051', '2061', '2081', '2091']);
    expect(pages.map((p) => p.appendixNumber)).toEqual(['5', '6', '8', '9']);
  });

  it('fills the one row of Appendix 6 with code 603 and the copyable amount', () => {
    const table = tableOf(pagesOf(withInterest), 'app6p1');
    expect(table.rows).toHaveLength(1);
    expect(cellsOf(table, 'row1')).toEqual([
      { kind: 'fixed', text: '1' },
      { kind: 'fixed', text: '603' },
      { kind: 'field', fieldId: 'app6.603.gross' },
    ]);
  });

  it('fills Appendix 9 Part II with ten columns, blank expenses, computed taxable income and the credit total', () => {
    const table = tableOf(pagesOf(withInterest), 'app9p2');
    expect(table.columns).toHaveLength(10);
    const [row] = table.rows;
    expect(row?.cells).toEqual([
      { kind: 'fixed', text: '1' },
      { kind: 'field', fieldId: 'app9p2.IE.country' },
      { kind: 'field', fieldId: 'app9p2.IE.incomeCode' },
      { kind: 'field', fieldId: 'app9p2.IE.methodCode' },
      { kind: 'field', fieldId: 'app9p2.IE.gross' },
      { kind: 'blank' },
      { kind: 'computed', value: '8.55' },
      { kind: 'field', fieldId: 'app9p2.IE.foreignTax' },
      { kind: 'field', fieldId: 'app9p2.IE.bgTax' },
      { kind: 'field', fieldId: 'app9p2.IE.allowedCredit' },
    ]);
    expect(table.rows.at(-1)).toEqual({
      id: 'total',
      variant: 'total',
      cells: [
        { kind: 'label', textKey: 'app9.part2Total', span: 9 },
        { kind: 'computed', value: '0.86' },
      ],
    });
  });

  it('makes the spans add up and resolves every text key in both languages', () => {
    for (const page of pagesOf(withInterest)) {
      const keys = [
        page.titleKey,
        page.subtitleKey,
        ...page.tables.flatMap((t) => [
          ...t.titleKeys,
          ...t.footnoteKeys,
          ...t.columns.map((c) => c.labelKey),
          ...t.rows.flatMap((r) => r.cells.flatMap((c) => (c.kind === 'label' ? [c.textKey] : []))),
        ]),
      ];
      for (const m of [bg, en])
        for (const key of keys) expect(declText(m, key).length, key).toBeGreaterThan(0);
      for (const table of page.tables) {
        for (const row of table.rows) {
          expect(
            row.cells.reduce((sum, cell) => sum + spanOf(cell), 0),
            `${table.id} ${row.id}`,
          ).toBe(table.columns.length);
        }
      }
    }
  });

  it('leaves out Appendix 9 when no interest had foreign tax', () => {
    const noCredit: OkCalcResult = { ...withInterest, appendix9Part2: [] };
    expect(pagesOf(noCredit).map((p) => p.id)).toEqual(['app5', 'app6', 'app8']);
  });
});

describe('buildDeclaration', () => {
  it('has the pages app5 and app8, and app8 has Part I and Part III', () => {
    const pages = pagesOf(result);
    expect(pages.map((p) => p.id)).toEqual(['app5', 'app8']);
    expect(pages.map((p) => p.formNumber)).toEqual(['2051', '2081']);
    expect(pages[1]?.tables.map((t) => t.id)).toEqual(['app8p1', 'app8p3']);
  });

  it('fills row 1 of Appendix 5 Table 2 with the four copyable fields', () => {
    const table = tableOf(pagesOf(result), 'app5t2');
    expect(table.columns.map((c) => c.number)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(cellsOf(table, 'row1')).toEqual([
      { kind: 'fixed', text: '1' },
      { kind: 'fixed', text: '508' },
      { kind: 'field', fieldId: 'app5.salePrice' },
      { kind: 'field', fieldId: 'app5.acquisitionCost' },
      { kind: 'field', fieldId: 'app5.profit' },
      { kind: 'field', fieldId: 'app5.loss' },
    ]);
    expect(cellsOf(table, 'row2')[1]).toEqual({ kind: 'fixed', text: '5082' });
    expect(cellsOf(table, 'row3')[1]).toEqual({ kind: 'fixed', text: '509' });
  });

  it('works out rows 4 to 7 as strings', () => {
    const table = tableOf(pagesOf(result), 'app5t2');
    const values = (rowId: string) =>
      cellsOf(table, rowId).flatMap((c) => (c.kind === 'computed' ? [c.value] : []));
    expect(values('row4')).toEqual(['42.18', '0.00']);
    expect(values('row5')).toEqual(['42.18']);
    expect(values('row6')).toEqual(['4.22']); // 10% of 42.18 = 4.218
    expect(values('row7')).toEqual(['37.96']);
    expect(table.rows.filter((r) => r.variant === 'total').map((r) => r.id)).toEqual([
      'row4',
      'row5',
      'row6',
      'row7',
    ]);
  });

  it('writes zero in row 5 when the losses are larger and rounds row 6 half up', () => {
    const lossy: OkCalcResult = {
      ...result,
      appendix5: {
        ...result.appendix5,
        profit: { ...result.appendix5.profit, value: '10.00' },
        loss: { ...result.appendix5.loss, value: '30.00' },
      },
    };
    const values = (r: OkCalcResult, rowId: string) =>
      cellsOf(tableOf(pagesOf(r), 'app5t2'), rowId).flatMap((c) => (c.kind === 'computed' ? [c.value] : []));
    expect(values(lossy, 'row5')).toEqual(['0.00']);
    expect(values(lossy, 'row6')).toEqual(['0.00']);
    expect(values(lossy, 'row7')).toEqual(['0.00']);

    const small: OkCalcResult = {
      ...result,
      appendix5: {
        ...result.appendix5,
        profit: { ...result.appendix5.profit, value: '0.05' },
        loss: { ...result.appendix5.loss, value: '0.00' },
      },
    };
    expect(values(small, 'row6')).toEqual(['0.01']); // 0.005 rounds half up
    expect(values(small, 'row7')).toEqual(['0.04']);
  });

  it('lists a Part I row per holding with the six form columns', () => {
    const table = tableOf(pagesOf(result), 'app8p1');
    expect(table.columns.map((c) => c.number)).toEqual(['', '1', '2', '3', '4', '5', '6']);
    expect(table.groupHeader).toEqual({ labelKey: 'app8.part1Cols.cost', fromColumn: 5, span: 2 });
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]?.cells).toEqual([
      { kind: 'fixed', text: '1', note: 'AAPL' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.kind' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.country' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.quantity' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.acquisitionDate' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.costOriginal' },
      { kind: 'field', fieldId: 'app8p1.US0378331005.costEur' },
    ]);
  });

  it('fills Part III with blank columns 7 and 8, the credit limit in column 10 and the total', () => {
    const table = tableOf(pagesOf(result), 'app8p3');
    expect(table.columns.map((c) => c.number)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
      '12',
    ]);
    const [row] = table.rows;
    expect(row?.cells[6]).toEqual({ kind: 'blank' });
    expect(row?.cells[7]).toEqual({ kind: 'blank' });
    expect(row?.cells[9]).toEqual({ kind: 'field', fieldId: 'app8p3.US5949181045.bgTax' });
    expect(row?.cells[11]).toEqual({ kind: 'field', fieldId: 'app8p3.US5949181045.taxDue' });

    const total = table.rows.at(-1);
    expect(total?.variant).toBe('total');
    const sum = fmt2(result.appendix8Part3.reduce((s, d) => s.plus(dec(d.taxDue)), new Dec(0)));
    expect(total?.cells).toEqual([
      { kind: 'label', textKey: 'app8.part3Total', span: 11 },
      { kind: 'computed', value: sum },
    ]);
  });

  it('adds up the total of Part III over several payers', () => {
    const [first] = result.appendix8Part3;
    const two: OkCalcResult = {
      ...result,
      appendix8Part3: [
        { ...first!, taxDue: '1.25' },
        { ...first!, instrumentKey: 'OTHER', taxDue: '2.10' },
      ],
    };
    expect(tableOf(pagesOf(two), 'app8p3').rows.at(-1)?.cells[1]).toEqual({
      kind: 'computed',
      value: '3.35',
    });
  });

  it('makes the spans of every row add up to the number of columns', () => {
    for (const table of pagesOf(result).flatMap((p) => p.tables)) {
      for (const row of table.rows) {
        expect(
          row.cells.reduce((sum, cell) => sum + spanOf(cell), 0),
          `${table.id} ${row.id}`,
        ).toBe(table.columns.length);
      }
    }
  });

  it('resolves every text key in both languages', () => {
    const keys = pagesOf(result).flatMap((page) => [
      page.titleKey,
      page.subtitleKey,
      ...(page.noteKey ? [page.noteKey] : []),
      ...page.tables.flatMap((t) => [
        ...t.titleKeys,
        ...t.footnoteKeys,
        ...(t.groupHeader ? [t.groupHeader.labelKey] : []),
        ...t.columns.map((c) => c.labelKey),
        ...t.rows.flatMap((r) => r.cells.flatMap((c) => (c.kind === 'label' ? [c.textKey] : []))),
      ]),
    ]);
    expect(keys.length).toBeGreaterThan(30);
    for (const m of [bg, en]) {
      for (const key of keys) expect(declText(m, key).length, key).toBeGreaterThan(0);
    }
  });

  it('throws for an unknown text key', () => {
    expect(() => declText(bg, 'app5.nope')).toThrow('Unknown declaration text key');
    expect(() => declText(bg, 'app5')).toThrow('not a text');
  });

  it('leaves out Appendix 5 when there is no sale', () => {
    const noSales: OkCalcResult = { ...result, sales: [] };
    expect(pagesOf(noSales).map((p) => p.id)).toEqual(['app8']);
  });

  it('shows only Part I when there is no dividend', () => {
    const noDividends: OkCalcResult = { ...result, appendix8Part3: [] };
    const pages = pagesOf(noDividends);
    expect(pages[1]?.tables.map((t) => t.id)).toEqual(['app8p1']);
  });

  it('has no page at all when there is nothing to declare', () => {
    const nothing: OkCalcResult = { ...result, sales: [], appendix8Part1: [], appendix8Part3: [] };
    expect(pagesOf(nothing)).toEqual([]);
  });
});
