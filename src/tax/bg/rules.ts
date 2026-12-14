export const EUR_BGN = '1.95583';
export const EURO_START = '2026-01-01';

export interface TaxYearRules {
  year: number;
  capitalGainsCode: '508';
  dividendIncomeCode: '8141';
  dividendMethodCode: '1';
  dividendTaxRate: string; // '0.05'
  interestIncomeCode: '603'; // Appendix 6, Part I
  interestTaxRate: string; // '0.10'
  // CHECK WITH NAP PORTAL (Jan 2027): the layout of Appendices 6 and 9 was taken from secondary sources.
  interestCreditMethodCode: '1'; // Appendix 9, Part II: ordinary tax credit
}

export const supportedTaxYears: Record<number, TaxYearRules> = {
  2026: {
    year: 2026,
    capitalGainsCode: '508',
    dividendIncomeCode: '8141',
    dividendMethodCode: '1',
    dividendTaxRate: '0.05',
    interestIncomeCode: '603',
    interestTaxRate: '0.10',
    interestCreditMethodCode: '1',
  },
};
