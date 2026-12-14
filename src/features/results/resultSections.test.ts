import { beforeAll, describe, expect, it } from 'vitest';
import { fixtureResult } from './fixtureResult';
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
  it('has the three sections in order', () => {
    expect(sections.map((s) => s.id)).toEqual(['app5', 'app8p1', 'app8p3']);
  });

  it('puts the four code 508 fields into one block', () => {
    const [app5] = sections;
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
    const part1 = sections[1];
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
    const block = sections[2]?.blocks[0];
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
  it('keeps all three sections when there are sales, holdings and dividends', () => {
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
