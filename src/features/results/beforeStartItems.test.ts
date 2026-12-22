import { beforeAll, describe, expect, it } from 'vitest';
import { bg } from '../../i18n/bg';
import { en } from '../../i18n/en';
import { buildBeforeStart } from './beforeStartItems';
import { fixtureResult, fixtureResultWithInterest } from './fixtureResult';
import { buildSections, visibleSections, type OkCalcResult } from '../../lib/resultSections';

let result: OkCalcResult;
let withInterest: OkCalcResult;

beforeAll(async () => {
  result = await fixtureResult();
  withInterest = await fixtureResultWithInterest();
});

const build = (r: OkCalcResult, m = bg) => buildBeforeStart(r, visibleSections(r, buildSections(r)), 2026, m);
const ids = (r: OkCalcResult) => build(r).map((i) => i.id);
const item = (r: OkCalcResult, id: string) => build(r).find((i) => i.id === id);

describe('buildBeforeStart', () => {
  it('lists the items for sales, holdings and a dividend covered by the foreign tax', () => {
    expect(ids(result)).toEqual([
      'period',
      'markAppendices',
      'rowsPart3',
      'otherIncome',
      'app5Part2',
      'noApp9',
      'proof',
      'app8NoTax',
      'euro',
    ]);
    expect(item(result, 'period')?.params).toEqual({ year: '2026', next: '2027' });
    expect(item(result, 'markAppendices')?.params.list).toBe('№ 5 и № 8');
    expect(item(result, 'rowsPart3')?.params.rows).toBe('ред 5 и ред 8');
    expect(item(result, 'euro')?.params).toEqual({ year: '2026' });
  });

  it('points three items at a picture of the form', () => {
    const withPictures = build(result)
      .filter((i) => i.illustration)
      .map((i) => [i.id, i.illustration]);
    expect(withPictures).toEqual([
      ['rowsPart3', 'mainPart3'],
      ['app5Part2', 'app5Part2'],
      ['proof', 'mainRow18'],
    ]);
    expect(item(result, 'rowsPart3')?.illustrationRows).toEqual(['5', '8']);
    expect(item(result, 'app5Part2')?.params).toEqual({ row7: '37.96' });
    const noSales: OkCalcResult = { ...result, sales: [] };
    expect(item(noSales, 'rowsPart3')?.illustrationRows).toEqual(['8']);
  });

  it('uses the words of the interface language', () => {
    const items = build(result, en);
    expect(items.find((i) => i.id === 'markAppendices')?.params.list).toBe('No. 5 and No. 8');
    expect(items.find((i) => i.id === 'rowsPart3')?.params.rows).toBe('row 5 and row 8');
  });

  it('leaves out Appendix 5 and its Part II when there is no sale', () => {
    const noSales: OkCalcResult = { ...result, sales: [] };
    expect(ids(noSales)).not.toContain('app5Part2');
    expect(item(noSales, 'markAppendices')?.params.list).toBe('№ 8');
    expect(item(noSales, 'rowsPart3')?.params.rows).toBe('ред 8');
  });

  it('asks for the tax to be paid when the dividends leave tax due', () => {
    const [first] = result.appendix8Part3;
    const due: OkCalcResult = { ...result, appendix8Part3: [{ ...first!, taxDue: '1.23' }] };
    expect(ids(due)).toContain('app8Tax');
    expect(ids(due)).not.toContain('app8NoTax');
    expect(item(due, 'app8Tax')?.params).toEqual({ amount: '1.23', next: '2027' });

    const two: OkCalcResult = {
      ...result,
      appendix8Part3: [
        { ...first!, taxDue: '1.25' },
        { ...first!, instrumentKey: 'OTHER', taxDue: '2.10' },
      ],
    };
    expect(item(two, 'app8Tax')?.params.amount).toBe('3.35');
  });

  it('does not ask for proof when no tax was withheld abroad', () => {
    const [first] = result.appendix8Part3;
    const none: OkCalcResult = { ...result, appendix8Part3: [{ ...first!, foreignTax: '0.00' }] };
    expect(ids(none)).not.toContain('proof');
  });

  it('has no dividend items without Part III', () => {
    const noDividends: OkCalcResult = { ...result, appendix8Part3: [] };
    const got = ids(noDividends);
    for (const id of ['noApp9', 'proof', 'app8Tax', 'app8NoTax']) expect(got).not.toContain(id);
    expect(item(noDividends, 'markAppendices')?.params.list).toBe('№ 5 и № 8');
  });
});

describe('buildBeforeStart, interest', () => {
  it('adds Appendix 6 and 9 to the appendices and to the rows of the main form', () => {
    expect(item(withInterest, 'markAppendices')?.params.list).toBe('№ 5, № 6, № 8 и № 9');
    expect(item(withInterest, 'rowsPart3')?.params.rows).toBe('ред 5, ред 6, ред 8 и ред 9');
    expect(item(withInterest, 'rowsPart3')?.illustrationRows).toEqual(['5', '6', '8', '9']);
  });

  it('lists the interest items and no longer says Appendix 9 is not needed', () => {
    expect(ids(withInterest)).toEqual([
      'period',
      'markAppendices',
      'rowsPart3',
      'otherIncome',
      'app5Part2',
      'app6Interest',
      'app9Credit',
      'proof',
      'proofInterest',
      'app8NoTax',
      'euro',
    ]);
    expect(item(withInterest, 'app6Interest')?.params).toEqual({
      amount: withInterest.appendix6.gross.value,
    });
    expect(item(withInterest, 'app9Credit')?.params).toEqual({ amount: '0.86' });
  });

  it('shows the row 18 picture under the interest proof when there is no dividend proof', () => {
    const noDividends: OkCalcResult = { ...withInterest, appendix8Part3: [] };
    expect(item(noDividends, 'proof')).toBeUndefined();
    expect(item(noDividends, 'proofInterest')?.illustration).toBe('mainRow18');
    expect(item(withInterest, 'proofInterest')?.illustration).toBeUndefined();
  });

  it('has interest items only for interest, and Appendix 9 only with a credit row', () => {
    for (const id of ['app6Interest', 'app9Credit', 'proofInterest']) expect(ids(result)).not.toContain(id);
    const noCredit: OkCalcResult = { ...withInterest, appendix9Part2: [] };
    expect(ids(noCredit)).toContain('app6Interest');
    expect(ids(noCredit)).toContain('noApp9');
    for (const id of ['app9Credit', 'proofInterest']) expect(ids(noCredit)).not.toContain(id);
    expect(item(noCredit, 'markAppendices')?.params.list).toBe('№ 5, № 6 и № 8');
  });
});
