import { beforeAll, describe, expect, it } from 'vitest';
import { bg } from '../../i18n/bg';
import { en } from '../../i18n/en';
import { explainField } from './explain';
import { fixtureResult, fixtureResultWithInterest } from './fixtureResult';
import { renderExplainLine } from './renderExplain';
import type { OkCalcResult } from '../../lib/resultSections';

let result: OkCalcResult;
let withInterest: OkCalcResult;

beforeAll(async () => {
  result = await fixtureResult();
  withInterest = await fixtureResultWithInterest();
});

describe('explainField', () => {
  it('explains the sale price: count first, then the conversion with its rate and the file row', () => {
    const lines = explainField(result, 'app5.salePrice');
    expect(lines[0]).toEqual({ key: 'salesCount', params: { count: '1' } });
    expect(lines).toContainEqual({
      key: 'convertEur',
      params: expect.objectContaining({ rate: '1.1664', rateDate: '2026-01-05', currency: 'USD' }),
    });
    expect(lines).toContainEqual({
      key: 'source',
      params: { file: 'account-statement.csv', row: '6' },
    });
  });

  it('explains the acquisition cost per sale with the average price before the sale', () => {
    const lines = explainField(result, 'app5.acquisitionCost');
    expect(lines[0]?.key).toBe('saleCost');
    expect(lines[0]?.params).toMatchObject({ symbol: 'AAPL', quantity: '1', cost: '171.73' });
  });

  it('explains profit and loss with the number of sales that count', () => {
    expect(explainField(result, 'app5.profit')[0]).toEqual({ key: 'gainsCount', params: { count: '1' } });
    expect(explainField(result, 'app5.profit')[1]).toMatchObject({
      key: 'saleGain',
      params: { date: '2026-01-05', symbol: 'AAPL', gain: '42.18' },
    });
    expect(explainField(result, 'app5.loss')).toEqual([{ key: 'lossesCount', params: { count: '0' } }]);
  });

  it('explains the AAPL euro cost with the leva step of the purchase', () => {
    const lines = explainField(result, 'app8p1.US0378331005.costEur');
    expect(lines).toContainEqual({
      key: 'convertBgn',
      params: expect.objectContaining({ rate: '1.6794', bgn: '671.76', rateDate: '2025-12-01' }),
    });
    expect(lines.some((l) => l.key === 'lot')).toBe(true);
    expect(lines.at(-1)?.key).toBe('averageNote');
  });

  it('says where a country comes from', () => {
    const id = 'app8p1.US0378331005.country';
    expect(explainField(result, id)).toEqual([{ key: 'countrySource', params: { source: 'file' } }]);
    expect(explainField(result, id, { userCountrySymbols: ['AAPL'] })).toEqual([
      { key: 'countrySource', params: { source: 'user' } },
    ]);
  });

  it('explains the dividend line by line down to the tax due', () => {
    const lines = explainField(result, 'app8p3.US5949181045.taxDue');
    expect(lines.map((l) => l.key)).toEqual(
      expect.arrayContaining(['dividend', 'convertEur', 'source', 'bgTax', 'credit', 'due']),
    );
    expect(lines.find((l) => l.key === 'due')?.params).toEqual({
      bgTax: '0.02',
      credit: '0.02',
      due: '0.00',
    });
  });

  it('explains the credit limit field like the other dividend fields', () => {
    const lines = explainField(result, 'app8p3.US5949181045.bgTax');
    expect(lines.map((l) => l.key)).toContain('bgTax');
  });

  it('gives nothing for fields without an explanation and for unknown ids', () => {
    expect(explainField(result, 'app8p3.US5949181045.incomeCode')).toEqual([]);
    expect(explainField(result, 'app8p1.US0378331005.kind')).toEqual([]);
    expect(explainField(result, 'app8p1.XX.costEur')).toEqual([]);
    expect(explainField(result, 'nonsense')).toEqual([]);
  });
});

describe('explainField, interest', () => {
  it('explains Appendix 6 payment by payment, then the sum', () => {
    const lines = explainField(withInterest, 'app6.603.gross');
    expect(lines.map((l) => l.key)).toEqual([
      'interest',
      'convertEur',
      'source',
      'interest',
      'source',
      'interest',
      'source',
      'interestSum',
    ]);
    expect(lines[0]?.params).toMatchObject({
      payer: 'Broker X',
      date: '2026-01-12',
      kind: 'broker-cash',
      gross: '10.00',
      currency: 'USD',
    });
    expect(lines[1]?.params).toMatchObject({ rate: '1.1692', rateDate: '2026-01-12', currency: 'USD' });
    expect(lines[2]?.params).toEqual({ file: 'interest.csv', row: '3' });
    expect(lines[5]?.params['kind']).toBe('securities-lending');
    expect(lines.at(-1)).toEqual({
      key: 'interestSum',
      params: { count: '3', total: withInterest.appendix6.gross.value },
    });
  });

  it('explains the Appendix 9 fields with the tax withheld, the 10% and the credit', () => {
    for (const field of ['gross', 'foreignTax', 'bgTax', 'allowedCredit']) {
      const lines = explainField(withInterest, `app9p2.IE.${field}`);
      expect(
        lines.map((l) => l.key),
        field,
      ).toEqual(['interestWithTax', 'convertEur', 'convertEur', 'source', 'interestBgTax', 'credit']);
    }
    const lines = explainField(withInterest, 'app9p2.IE.allowedCredit');
    expect(lines.find((l) => l.key === 'interestBgTax')?.params).toEqual({ gross: '8.55', bgTax: '0.86' });
    expect(lines.at(-1)?.params).toEqual({ foreignTax: '1.71', bgTax: '0.86', credit: '0.86' });
  });

  it('says where the country comes from, and gives nothing for codes or unknown rows', () => {
    expect(explainField(withInterest, 'app9p2.IE.country')).toEqual([
      { key: 'countrySource', params: { source: 'file' } },
    ]);
    expect(explainField(withInterest, 'app9p2.IE.country', { userCountrySymbols: ['BROKERX'] })).toEqual([
      { key: 'countrySource', params: { source: 'user' } },
    ]);
    expect(explainField(withInterest, 'app9p2.IE.incomeCode')).toEqual([]);
    expect(explainField(withInterest, 'app9p2.XX.gross')).toEqual([]);
    expect(explainField(withInterest, 'app6.603.other')).toEqual([]);
  });

  it('writes the interest lines in both languages', () => {
    const lines = explainField(withInterest, 'app9p2.IE.gross');
    expect(renderExplainLine(lines[0]!, bg, 'bg')).toBe(
      'Broker X, лихва от 12.01.2026 (пари по сметката): бруто 10,00 USD, удържан данък 2,00 USD',
    );
    expect(renderExplainLine(lines[0]!, en, 'en')).toBe(
      'Broker X, interest of 12.01.2026 (cash in the account): gross 10.00 USD, tax withheld 2.00 USD',
    );
    expect(
      renderExplainLine(
        lines.find((l) => l.key === 'interestBgTax')!,
        bg,
        'bg',
      ),
    ).toBe('10% от 8,55 € = 0,86 €');
    const sum = explainField(withInterest, 'app6.603.gross').at(-1)!;
    expect(renderExplainLine(sum, en, 'en')).toBe(
      `Sum of the interest in euro (payments: 3) = ${withInterest.appendix6.gross.value} €`,
    );
  });
});

describe('renderExplainLine', () => {
  it('writes the conversion line in Bulgarian with formatted numbers and dates', () => {
    const [line] = explainField(result, 'app5.salePrice').filter((l) => l.key === 'convertEur');
    const text = renderExplainLine(line!, bg, 'bg');
    expect(text).toContain('249,50 USD ÷ 1,1664 (курс на БНБ от 05.01.2026) = 213,906 €');
  });

  it('writes the leva step in English', () => {
    const lines = explainField(result, 'app8p1.US0378331005.costEur').filter((l) => l.key === 'convertBgn');
    expect(renderExplainLine(lines[0]!, en, 'en')).toBe(
      '400.00 USD × 1.6794 leva per 1 USD (BNB rate of 01.12.2025) = 671.76 leva ÷ 1.95583 = 343.4654 €',
    );
  });

  it('writes the country source and the file row', () => {
    expect(renderExplainLine({ key: 'countrySource', params: { source: 'user' } }, bg, 'bg')).toBe(
      'Държава: въведена от вас',
    );
    expect(renderExplainLine({ key: 'source', params: { file: 'a.csv', row: '6' } }, bg, 'bg')).toBe(
      'Файл a.csv, ред 6',
    );
  });

  it('writes the position of a manual entry instead of a file row', () => {
    const line = { key: 'manualSource' as const, params: { row: '2' } };
    expect(renderExplainLine(line, bg, 'bg')).toBe('Ръчно въведено, запис 2');
    expect(renderExplainLine(line, en, 'en')).toBe('Entered by hand, entry 2');
  });
});
