import { beforeAll, describe, expect, it } from 'vitest';
import type { ManualEntry } from '../../brokers/manual';
import type { PayoutKind, PayoutTool } from '../../core/events';
import { bg } from '../../i18n/bg';
import { en } from '../../i18n/en';
import { buildSections, visibleSections, type OkCalcResult } from '../../lib/resultSections';
import { compute, prepare } from '../../pipeline';
import { buildBeforeStart } from './beforeStartItems';
import { buildDeclaration, declText, type DeclCell, type DeclPage } from './declaration/declarationLayout';
import { explainField } from './explain';
import { resultsToCsv } from './exportCsv';
import { renderExplainLine } from './renderExplain';

/** The two made-up payouts, one tool each, with the kind of income of each. */
async function resultOf(first: PayoutKind, second: PayoutKind = first): Promise<OkCalcResult> {
  const entry = (id: string, tool: PayoutTool, date: string, amount: string): ManualEntry => ({
    id,
    kind: 'payout',
    tool,
    date,
    currency: 'USD',
    amount,
    taxWithheld: '0',
  });
  const entries = [
    entry('a', 'content-monetization', '2026-01-12', '500.00'),
    entry('b', 'stars', '2026-01-09', '300.00'),
  ];
  const outcome = await compute(prepare([], 2026, entries), {
    countries: {},
    payoutKinds: { 'content-monetization': first, stars: second },
  });
  if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
  return outcome.result;
}

const sectionsOf = (r: OkCalcResult) => visibleSections(r, buildSections(r));
const pagesOf = (r: OkCalcResult): DeclPage[] => buildDeclaration(r, sectionsOf(r));
const itemsOf = (r: OkCalcResult) => buildBeforeStart(r, sectionsOf(r), 2026, bg);
const idsOf = (r: OkCalcResult) => itemsOf(r).map((i) => i.id);

let freelance: OkCalcResult;
let twoCodes: OkCalcResult;
let three: OkCalcResult;
let ads: OkCalcResult;
let business: OkCalcResult;

beforeAll(async () => {
  freelance = await resultOf('freelance');
  twoCodes = await resultOf('freelance', 'contract');
  three = await resultOf('copyright', 'freelance');
  ads = await resultOf('ads');
  business = await resultOf('business');
});

describe('payout sections', () => {
  it('has a block per code, one per group of expenses and one for row 6', () => {
    const [app3, ...rest] = sectionsOf(twoCodes);
    expect(rest).toEqual([]);
    expect(app3?.blocks.map((b) => [b.id, b.titleParams])).toEqual([
      ['app3.306', { code: '306' }],
      ['app3.307', { code: '307' }],
      ['app3.25', { percent: '25' }],
      ['app3.total', {}],
    ]);
    expect(app3?.blocks.flatMap((b) => b.fields).map((f) => [f.id, f.value])).toEqual([
      ['app3.306.gross', '427.64'],
      ['app3.307.gross', '257.69'],
      ['app3.25.gross', '685.33'],
      ['app3.25.expenses', '171.33'],
      ['app3.25.taxable', '514.00'],
      ['app3.total', '514.00'],
    ]);
  });

  it('has code 606 in Appendix 6', () => {
    const sections = sectionsOf(ads);
    expect(sections.map((s) => s.id)).toEqual(['app6']);
    expect(sections[0]?.blocks[0]?.titleParams).toEqual({ code: '606' });
    expect(sections[0]?.blocks[0]?.fields.map((f) => [f.id, f.value])).toEqual([
      ['app6.606.gross', '685.33'],
    ]);
  });

  it("has no section at all for a trader's payouts", () => {
    expect(sectionsOf(business)).toEqual([]);
    expect(pagesOf(business)).toEqual([]);
  });

  it('writes the rows to the CSV, with a title for row 6', () => {
    const lines = resultsToCsv(sectionsOf(freelance), bg).split('\r\n');
    expect(lines).toContain('Приложение 3 · Част I;25% разходи;Облагаем доход (ред 5);514,00');
    expect(lines).toContain('Приложение 3 · Част I;Общо;Общ облагаем доход (ред 6);514,00');
    expect(resultsToCsv(sectionsOf(ads), bg)).toContain(
      'Приложение 6 · Част I;Код 606;Други доходи, брутна сума (без разходи);685,33',
    );
    expect(resultsToCsv(sectionsOf(business), bg)).toBe(`${bg.results.csvHeader}\r\n`);
  });
});

describe('Appendix 3 in the declaration view', () => {
  const cell = (fieldId: string): DeclCell => ({ kind: 'field', fieldId });
  const blank: DeclCell = { kind: 'blank' };
  const rowOf = (r: OkCalcResult, id: string): DeclCell[] =>
    pagesOf(r)[0]
      ?.tables[0]?.rows.find((row) => row.id === id)
      ?.cells.slice(2) ?? [];

  it('puts 304 in the 40% columns and 306 in the 25% columns', () => {
    const [page] = pagesOf(three);
    expect(page).toMatchObject({ id: 'app3', formNumber: '2031', appendixNumber: '3' });
    expect(rowOf(three, 'row1')).toEqual([
      blank,
      blank,
      { kind: 'fixed', text: '304' },
      cell('app3.304.gross'),
      { kind: 'fixed', text: '306' },
      cell('app3.306.gross'),
    ]);
    expect(rowOf(three, 'row4')).toEqual([
      blank,
      blank,
      blank,
      cell('app3.40.expenses'),
      blank,
      cell('app3.25.expenses'),
    ]);
  });

  it('gives 306 and 307 a line each in row 1 and one amount together below', () => {
    expect(rowOf(twoCodes, 'row1')).toEqual([
      blank,
      blank,
      blank,
      blank,
      { kind: 'fixed', text: '306' },
      cell('app3.306.gross'),
    ]);
    expect(rowOf(twoCodes, 'row1.2').slice(4)).toEqual([
      { kind: 'fixed', text: '307' },
      cell('app3.307.gross'),
    ]);
    expect(rowOf(twoCodes, 'row3').slice(4)).toEqual([blank, cell('app3.25.gross')]);
  });

  it('has rows 1 to 10, row 6 as the total and the other rows blank, with every span and text in place', () => {
    const table = pagesOf(three)[0]!.tables[0]!;
    expect(table.rows.map((r) => r.id)).toEqual(Array.from({ length: 10 }, (_, i) => `row${i + 1}`));
    for (const id of ['row2', 'row7', 'row8', 'row9', 'row10']) {
      expect(rowOf(three, id), id).toEqual([blank, blank, blank, blank, blank, blank]);
    }
    expect(table.rows.find((r) => r.id === 'row6')?.cells.at(-1)).toEqual(cell('app3.total'));
    for (const row of table.rows) {
      const span = row.cells.reduce((sum, c) => sum + (c.kind === 'label' ? c.span : 1), 0);
      expect(span, row.id).toBe(table.columns.length);
      for (const c of row.cells) {
        if (c.kind !== 'label') continue;
        expect(declText(bg, c.textKey)).toBeTruthy();
        expect(declText(en, c.textKey)).toBeTruthy();
      }
    }
  });

  it('mentions Part III only for codes 304 and 307', () => {
    expect(pagesOf(three)[0]?.tables[0]?.footnoteKeys).toEqual(['app3.note', 'app3.partIII']);
    expect(pagesOf(twoCodes)[0]?.tables[0]?.footnoteKeys).toContain('app3.partIII');
    expect(pagesOf(freelance)[0]?.tables[0]?.footnoteKeys).toEqual(['app3.note']);
  });

  it('puts code 606 into the Appendix 6 table', () => {
    const table = pagesOf(ads)[0]!.tables[0]!;
    expect(table.titleKeys).toEqual(['app6.part1Other']);
    expect(table.rows.map((r) => r.cells)).toEqual([
      [{ kind: 'fixed', text: '1' }, { kind: 'fixed', text: '606' }, cell('app6.606.gross')],
    ]);
    expect(table.footnoteKeys).toEqual(['euroNote', 'app6.noteOther']);
  });
});

describe('payout explanations', () => {
  const textOf = (r: OkCalcResult, id: string) =>
    explainField(r, id).map((line) => renderExplainLine(line, bg, 'bg'));

  it('shows each payout with its rate and entry, then the sum', () => {
    const lines = textOf(freelance, 'app3.306.gross');
    expect(lines[0]).toBe('Meta · Stars (звезди), плащане от 09.01.2026: 300,00 USD');
    expect(lines).toContain('Ръчно въведено, запис 2');
    expect(lines.some((l) => l.includes('1,1642') && l.includes('09.01.2026'))).toBe(true);
    expect(lines.at(-1)).toBe('Сбор на плащанията в евро (брой: 2) = 685,33 €');
    expect(textOf(ads, 'app6.606.gross')).toEqual(lines);
  });

  it('shows the expenses, row 5 and row 6', () => {
    expect(textOf(freelance, 'app3.25.expenses')).toEqual(['25% от 685,33 € = 171,33 €']);
    expect(textOf(three, 'app3.40.expenses')).toEqual(['40% от 427,64 € = 171,06 €']);
    expect(textOf(freelance, 'app3.25.taxable')).toEqual(['685,33 € − 171,33 € = 514,00 €']);
    expect(textOf(three, 'app3.total')).toEqual([
      'Облагаем доход при 40% разходи: 256,58 €',
      'Облагаем доход при 25% разходи: 193,27 €',
      'Общо = 449,85 €',
    ]);
    expect(textOf(twoCodes, 'app3.25.gross')).toEqual([
      'Код 306: 427,64 €',
      'Код 307: 257,69 €',
      'Сбор на кодовете с еднакви разходи = 685,33 €',
    ]);
    expect(explainField(freelance, 'app3.999.gross')).toEqual([]);
  });
});

describe('before you start, with payouts', () => {
  const notes = ['socialSecurity', 'vat', 'advanceTax'];

  it('marks Appendix 3 and says what is not calculated', () => {
    const items = itemsOf(freelance);
    expect(idsOf(freelance)).toEqual(
      expect.arrayContaining(['period', 'markAppendices', 'app3Other', ...notes]),
    );
    expect(items.find((i) => i.id === 'markAppendices')?.params.list).toBe('№ 3');
    expect(items.find((i) => i.id === 'rowsPart3')?.illustrationRows).toEqual(['3']);
  });

  it('asks for Appendix 6 with code 606, without the interest line', () => {
    expect(idsOf(ads)).toEqual(expect.arrayContaining(['app6Other', ...notes]));
    expect(idsOf(ads)).not.toContain('app6Interest');
    expect(idsOf(ads)).not.toContain('app3Other');
    expect(itemsOf(ads).find((i) => i.id === 'app6Other')?.params.amount).toBe('685.33');
  });

  it("names Appendix 2 and 30 June for a trader's payouts", () => {
    expect(idsOf(business)).toEqual(expect.arrayContaining(['periodBusiness', ...notes]));
    expect(idsOf(business)).not.toContain('period');
    expect(itemsOf(business).find((i) => i.id === 'markAppendices')?.params.list).toBe('№ 2');
    expect(bg.beforeStart.items.periodBusiness).toContain('30 юни');
  });
});
