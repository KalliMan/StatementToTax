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
  // CHECK WITH NAP PORTAL (Jan 2027): the layout of Appendix 3 was taken from an older form.
  /** Appendix 3, Part I: the groups by flat expenses, and the code of each kind of income in them. */
  appendix3: readonly {
    id: '40' | '25';
    expenseRate: string;
    codes: readonly { kind: 'copyright' | 'freelance' | 'contract'; code: '304' | '306' | '307' }[];
  }[];
  otherIncomeCode: '606'; // Appendix 6, Part I: income from ads shown on a profile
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
    appendix3: [
      { id: '40', expenseRate: '0.40', codes: [{ kind: 'copyright', code: '304' }] },
      {
        id: '25',
        expenseRate: '0.25',
        codes: [
          { kind: 'freelance', code: '306' },
          { kind: 'contract', code: '307' },
        ],
      },
    ],
    otherIncomeCode: '606',
  },
};
