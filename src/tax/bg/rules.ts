export const EUR_BGN = '1.95583';
export const EURO_START = '2026-01-01';

export interface TaxYearRules {
  year: number;
  capitalGainsCode: '508';
  dividendIncomeCode: '8141';
  dividendMethodCode: '1';
  dividendTaxRate: string; // '0.05'
}

export const supportedTaxYears: Record<number, TaxYearRules> = {
  2026: {
    year: 2026,
    capitalGainsCode: '508',
    dividendIncomeCode: '8141',
    dividendMethodCode: '1',
    dividendTaxRate: '0.05',
  },
};
