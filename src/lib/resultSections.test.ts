import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureResult, fixtureResultWithInterest } from '../features/results/fixtureResult';
import {
  buildSections,
  findField,
  firstFieldId,
  visibleSections,
  type OkCalcResult,
  type ResultSection,
} from './resultSections';

let result: OkCalcResult;
let sections: ResultSection[];

beforeAll(async () => {
  result = await fixtureResult();
  sections = buildSections(result);
});

describe('buildSections', () => {
  it('has the six sections in form order', () => {
    expect(sections.map((s) => s.id)).toEqual(['app3', 'app5', 'app6', 'app8p1', 'app8p3', 'app9p2']);
  });

  it('puts the four code 508 fields into one block', () => {
    const app5 = sections.find((s) => s.id === 'app5');
    expect(app5?.blocks).toHaveLength(1);
    expect(app5?.blocks[0]?.titleParams).toEqual({ code: '508' });
    expect(app5?.blocks[0]?.fields.map((f) => [f.id, f.value])).toEqual([
      ['app5.salePrice', '213.91'],
      ['app5.acquisitionCost', '171.73'],
      ['app5.profit', '42.18'],
      ['app5.loss', '0.00'],
    ]);
  });

  it('has a Part I block with AAPL and MSFT', () => {
    const part1 = sections.find((s) => s.id === 'app8p1');
    expect(part1?.blocks.map((b) => b.id)).toEqual(['app8p1.US0378331005', 'app8p1.US5949181045']);
    expect(part1?.blocks.map((b) => b.titleParams.name)).toEqual([
      'AAPL · Apple Inc',
      'MSFT · Microsoft Corp',
    ]);
    const aapl = part1?.blocks[0]?.fields;
    expect(aapl?.map((f) => f.labelKey)).toEqual([
      'kind',
      'country',
      'quantity',
      'acquisitionDate',
      'costOriginal',
      'costEur',
    ]);
    expect(aapl?.find((f) => f.labelKey === 'costOriginal')).toMatchObject({
      value: '200.00',
      currency: 'USD',
      kind: 'amount',
    });
    expect(aapl?.find((f) => f.labelKey === 'kind')).toMatchObject({ kind: 'text', valueKey: 'shares' });
    expect(aapl?.find((f) => f.labelKey === 'costEur')?.value).toBe('171.73');
  });

  it('has a Part III block for the payer with its codes and amounts', () => {
    const block = sections.find((s) => s.id === 'app8p3')?.blocks[0];
    expect(block?.fields.map((f) => [f.labelKey, f.value])).toEqual([
      ['payer', 'Microsoft Corp'],
      ['country', 'US'],
      ['incomeCode', '8141'],
      ['methodCode', '1'],
      ['gross', '0.38'],
      ['foreignTax', '0.06'],
      ['bgTax', '0.02'],
      ['allowedCredit', '0.02'],
      ['taxDue', '0.00'],
    ]);
  });

  it('gives every field a unique id', () => {
    const ids = sections.flatMap((s) => s.blocks.flatMap((b) => b.fields.map((f) => f.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('finds fields by id and the first field', () => {
    expect(firstFieldId(sections)).toBe('app5.salePrice');
    expect(findField(sections, 'app5.loss')?.labelKey).toBe('loss');
    expect(findField(sections, 'nope')).toBeUndefined();
    expect(findField(sections, null)).toBeUndefined();
  });
});

describe('visibleSections', () => {
  it('keeps the three sections when there are sales, holdings and dividends (no interest)', () => {
    expect(visibleSections(result, sections).map((s) => s.id)).toEqual(['app5', 'app8p1', 'app8p3']);
  });

  it('hides Appendix 5 when the year has no sale', () => {
    const noSales = { ...result, sales: [] };
    expect(visibleSections(noSales, sections).map((s) => s.id)).toEqual(['app8p1', 'app8p3']);
  });

  it('hides Part I and Part III when they have no rows', () => {
    const noRows = { ...result, appendix8Part1: [], appendix8Part3: [] };
    expect(visibleSections(noRows, buildSections(noRows)).map((s) => s.id)).toEqual(['app5']);
    const nothing = { ...noRows, sales: [] };
    expect(visibleSections(nothing, buildSections(nothing))).toEqual([]);
  });
});

describe('interest sections', () => {
  let withInterest: OkCalcResult;
  let all: ResultSection[];

  beforeAll(async () => {
    withInterest = await fixtureResultWithInterest();
    all = buildSections(withInterest);
  });

  it('shows Appendix 6 and Appendix 9 Part II in form order', () => {
    expect(visibleSections(withInterest, all).map((s) => s.id)).toEqual([
      'app5',
      'app6',
      'app8p1',
      'app8p3',
      'app9p2',
    ]);
  });

  it('has one code 603 field with the summed euro amount', () => {
    const block = all.find((s) => s.id === 'app6')?.blocks[0];
    expect(block?.titleParams).toEqual({ code: '603' });
    expect(block?.fields.map((f) => [f.id, f.labelKey, f.kind, f.value])).toEqual([
      ['app6.603.gross', 'interestGross', 'amount', withInterest.appendix6.gross.value],
    ]);
  });

  it('has one Appendix 9 block per payer country with the credit fields', () => {
    const blocks = all.find((s) => s.id === 'app9p2')?.blocks ?? [];
    expect(blocks.map((b) => [b.id, b.titleParams])).toEqual([['app9p2.IE', { n: '1', name: 'Broker X' }]]);
    expect(blocks[0]?.fields.map((f) => [f.id, f.value])).toEqual([
      ['app9p2.IE.country', 'IE'],
      ['app9p2.IE.incomeCode', '603'],
      ['app9p2.IE.methodCode', '1'],
      ['app9p2.IE.gross', '8.55'],
      ['app9p2.IE.foreignTax', '1.71'],
      ['app9p2.IE.bgTax', '0.86'],
      ['app9p2.IE.allowedCredit', '0.86'],
    ]);
    const ids = all.flatMap((s) => s.blocks.flatMap((b) => b.fields.map((f) => f.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('hides Appendix 6 without interest and Appendix 9 without a row', () => {
    const none = { ...withInterest, appendix6: { ...withInterest.appendix6, items: [] }, appendix9Part2: [] };
    expect(visibleSections(none, buildSections(none)).map((s) => s.id)).toEqual(['app5', 'app8p1', 'app8p3']);
    const noCredit = { ...withInterest, appendix9Part2: [] };
    expect(visibleSections(noCredit, buildSections(noCredit)).map((s) => s.id)).toEqual([
      'app5',
      'app6',
      'app8p1',
      'app8p3',
    ]);
  });
});
