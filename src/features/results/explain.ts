import { MANUAL_BROKER } from '../../brokers/manual';
import type { Messages } from '../../i18n/bg';
import { Dec } from '../../core/decimal';
import type { Conversion } from '../../tax/bg/conversion';
import { EUR_BGN } from '../../tax/bg/rules';
import type { Instrument, SourceRef } from '../../core/events';
import type {
  Appendix3Group,
  DividendRow,
  HoldingRow,
  InterestCreditRow,
  InterestItem,
  PayoutItem,
  SaleDetail,
} from '../../tax/bg/results';
import type { OkCalcResult } from '../../lib/resultSections';

/** Keys of `m.explain` that are lines (the country source names and the interest kinds are parts of a line). */
export type ExplainKey = Exclude<
  keyof Messages['explain'],
  'countryFromFile' | 'countryFromUser' | 'interestKindBrokerCash' | 'interestKindLending'
>;

export interface ExplainLine {
  key: ExplainKey;
  params: Record<string, string>; // engine strings; the component formats amounts and dates by language
}

export interface ExplainOptions {
  /** Upper-case symbols whose country the user chose (they are not in the broker files). */
  userCountrySymbols?: readonly string[];
}

const line = (key: ExplainKey, params: Record<string, string>): ExplainLine => ({ key, params });

/** A row of a file, or (for a manual entry, which has no file) the position of the entry in the user's list. */
const sourceLine = (source: SourceRef): ExplainLine =>
  source.broker === MANUAL_BROKER
    ? line('manualSource', { row: String(source.row) })
    : line('source', { file: source.file, row: String(source.row) });

/** The conversion of one amount to euro: the rate and its date, the leva step before 2026, and the euro result. */
// OPEN QUESTION: no-rate-day
// OPEN QUESTION: leva-cost-rounding
function conversionLines(c: Conversion): ExplainLine[] {
  const { amount, currency } = c.original;
  const quote = c.quote;
  if (quote) {
    if (c.bgn === undefined) {
      const lines = [
        line('convertEur', { amount, currency, rate: quote.rate, rateDate: quote.rateDate, eur: c.eur }),
      ];
      if (quote.noRateDay) {
        lines.push(line('noRateDay', { date: quote.requestedDate, rateDate: quote.rateDate }));
      }
      return lines;
    }
    const lines = [
      line('convertBgn', {
        amount,
        currency,
        rate: quote.rate,
        unit: `${quote.unit} ${currency}`,
        rateDate: quote.rateDate,
        bgn: c.bgn,
        eur: c.eur,
      }),
    ];
    if (quote.noRateDay) {
      lines.push(line('noRateDay', { date: quote.requestedDate, rateDate: quote.rateDate }));
    }
    return lines;
  }
  // No quote: the amount is in euro or in leva, which are tied by the fixed rate.
  if (c.bgn !== undefined) {
    const rate = currency === 'EUR' ? EUR_BGN : '1';
    return [
      line('convertBgn', {
        amount,
        currency,
        rate,
        unit: `1 ${currency}`,
        rateDate: c.date,
        bgn: c.bgn,
        eur: c.eur,
      }),
    ];
  }
  if (currency === 'BGN') {
    return [line('convertEur', { amount, currency, rate: EUR_BGN, rateDate: c.date, eur: c.eur })];
  }
  return []; // euro in 2026 or later: nothing to convert
}

/** What the user knows a coin or share as: a crypto instrument's symbol carries an internal prefix. */
const symbolOf = (i: Instrument): string => (i.kind === 'crypto' ? (i.name ?? i.symbol) : i.symbol);

const isPositive = (value: string): boolean => new Dec(value).gt(0);
const isNegative = (value: string): boolean => new Dec(value).lt(0);

function saleProceedsLines(sale: SaleDetail): ExplainLine[] {
  return [
    line('saleProceeds', {
      date: sale.date,
      symbol: symbolOf(sale.instrument),
      quantity: sale.quantity,
    }),
    ...sale.salePrice.conversions.flatMap(conversionLines),
    // OPEN QUESTION: crypto-fee-coin
    ...(sale.feeCoin
      ? [
          line('feeCoin', {
            quantity: sale.feeCoin.quantity,
            coin: sale.feeCoin.coin,
            cost: sale.feeCoin.costEur,
          }),
        ]
      : []),
    sourceLine(sale.source),
  ];
}

function saleCostLines(sale: SaleDetail): ExplainLine[] {
  return [
    line('saleCost', {
      symbol: symbolOf(sale.instrument),
      quantity: sale.quantity,
      average: sale.cost.averageEurPerShareBefore,
      cost: sale.cost.eur,
    }),
    sourceLine(sale.source),
  ];
}

function saleGainLines(sale: SaleDetail): ExplainLine[] {
  return [
    line('saleGain', { date: sale.date, symbol: symbolOf(sale.instrument), gain: sale.gain }),
    sourceLine(sale.source),
  ];
}

function appendix5Lines(sales: SaleDetail[], field: string): ExplainLine[] {
  switch (field) {
    case 'salePrice':
      return [line('salesCount', { count: String(sales.length) }), ...sales.flatMap(saleProceedsLines)];
    case 'acquisitionCost':
      return sales.flatMap(saleCostLines);
    case 'profit': {
      const gains = sales.filter((s) => isPositive(s.gain));
      return [line('gainsCount', { count: String(gains.length) }), ...gains.flatMap(saleGainLines)];
    }
    case 'loss': {
      const losses = sales.filter((s) => isNegative(s.gain));
      return [line('lossesCount', { count: String(losses.length) }), ...losses.flatMap(saleGainLines)];
    }
    default:
      return [];
  }
}

function countryLine(symbol: string, options: ExplainOptions): ExplainLine {
  const fromUser = options.userCountrySymbols?.includes(symbol.toUpperCase()) ?? false;
  return line('countrySource', { source: fromUser ? 'user' : 'file' });
}

function holdingLines(holding: HoldingRow, field: string, options: ExplainOptions): ExplainLine[] {
  switch (field) {
    case 'country':
      return [countryLine(holding.instrument.symbol, options)];
    case 'quantity':
    case 'acquisitionDate':
    case 'costOriginal':
    case 'costEur':
      return [
        ...holding.lots.flatMap((lot) => [
          line('lot', {
            date: lot.date,
            quantity: lot.quantity,
            amount: lot.costOriginal.amount,
            currency: lot.costOriginal.currency,
          }),
          ...lot.conversions.flatMap(conversionLines),
          // OPEN QUESTION: fee-other-currency
          ...(lot.convertedFee
            ? [
                line('convertedFee', {
                  fee: lot.convertedFee.fee.amount,
                  feeCurrency: lot.convertedFee.fee.currency,
                  converted: lot.convertedFee.amount,
                  currency: lot.costOriginal.currency,
                  date: lot.date,
                }),
              ]
            : []),
          // OPEN QUESTION: mixed-currency-cost
          ...(lot.convertedCost
            ? [
                line('convertedCost', {
                  amount: lot.costOriginal.amount,
                  currency: lot.costOriginal.currency,
                  converted: lot.convertedCost.amount,
                  holdingCurrency: lot.convertedCost.currency,
                  date: lot.date,
                }),
              ]
            : []),
          sourceLine(lot.source),
        ]),
        line('averageNote', {}),
      ];
    default:
      return [];
  }
}

function dividendLines(row: DividendRow, field: string, options: ExplainOptions): ExplainLine[] {
  switch (field) {
    case 'country':
      return [countryLine(row.instrument.symbol, options)];
    case 'gross':
    case 'foreignTax':
    case 'bgTax':
    case 'allowedCredit':
    case 'taxDue':
      return [
        ...row.items.flatMap((item) => [
          line('dividend', {
            date: item.date,
            gross: item.gross.original.amount,
            tax: item.tax.original.amount,
            currency: item.gross.original.currency,
          }),
          ...conversionLines(item.gross),
          ...conversionLines(item.tax),
          sourceLine(item.source),
        ]),
        line('bgTax', { gross: row.gross, bgTax: row.bgTax }),
        line('credit', { foreignTax: row.foreignTax, bgTax: row.bgTax, credit: row.allowedCredit }),
        line('due', { bgTax: row.bgTax, credit: row.allowedCredit, due: row.taxDue }),
      ];
    default:
      return [];
  }
}

/** The payment: who paid, when, what kind and how much (with the tax withheld when the line is for Appendix 9). */
function interestItemLines(item: InterestItem, withTax: boolean): ExplainLine[] {
  const params = {
    payer: item.payer.name ?? item.payer.symbol,
    date: item.date,
    kind: item.kind,
    gross: item.gross.original.amount,
    currency: item.gross.original.currency,
  };
  return [
    withTax && item.tax
      ? line('interestWithTax', { ...params, tax: item.tax.original.amount })
      : line('interest', params),
    ...conversionLines(item.gross),
    ...(withTax && item.tax ? conversionLines(item.tax) : []),
    sourceLine(item.source),
  ];
}

function appendix6Lines(result: OkCalcResult, field: string): ExplainLine[] {
  if (field !== 'gross') return [];
  const { items, gross } = result.appendix6;
  return [
    ...items.flatMap((item) => interestItemLines(item, false)),
    line('interestSum', { count: String(items.length), total: gross.value }),
  ];
}

function interestCreditLines(row: InterestCreditRow, field: string, options: ExplainOptions): ExplainLine[] {
  switch (field) {
    case 'country': {
      const payer = row.items[0]?.payer.symbol ?? '';
      return [countryLine(payer, options)];
    }
    case 'gross':
    case 'foreignTax':
    case 'bgTax':
    case 'allowedCredit':
      return [
        ...row.items.flatMap((item) => interestItemLines(item, true)),
        line('interestBgTax', { gross: row.gross, bgTax: row.bgTax }),
        line('credit', { foreignTax: row.foreignTax, bgTax: row.bgTax, credit: row.allowedCredit }),
      ];
    default:
      return [];
  }
}

/** The payments that add up to one total: who paid, through which tool, when and how much, then the sum. */
// OPEN QUESTION: payout-amount
function payoutLines(items: PayoutItem[], total: string): ExplainLine[] {
  return [
    ...items.flatMap((item) => [
      line('payout', {
        payer: item.payer,
        tool: item.tool,
        date: item.date,
        gross: item.gross.original.amount,
        currency: item.gross.original.currency,
      }),
      ...conversionLines(item.gross),
      sourceLine(item.source),
    ]),
    line('payoutSum', { count: String(items.length), total }),
  ];
}

const percentOf = (rate: string): string => new Dec(rate).times(100).toFixed();

/** Rows 3 to 5 of Appendix 3 for one group of flat expenses. */
function appendix3Lines(group: Appendix3Group, field: string): ExplainLine[] {
  const { codes, gross, expenses, taxable, expenseRate } = group;
  switch (field) {
    case 'gross':
      return [
        ...codes.map((c) => line('payoutCodeGross', { code: c.code, gross: c.gross.value })),
        line('payoutGroupGross', { total: gross }),
      ];
    case 'expenses':
      return [line('flatExpenses', { percent: percentOf(expenseRate), gross, expenses })];
    case 'taxable':
      return [line('payoutTaxable', { gross, expenses, taxable })];
    default:
      return [];
  }
}

/** Row 6 of Appendix 3: what is taxable in each group, then their sum. */
function appendix3TotalLines(result: OkCalcResult): ExplainLine[] {
  return [
    ...result.appendix3.map((group) =>
      line('payoutGroupTaxable', { percent: percentOf(group.expenseRate), taxable: group.taxable }),
    ),
    line('payoutTotal', { total: result.appendix3Total }),
  ];
}

/** Splits 'app8p1.<instrument key>.<field>' at the first and the last dot (a symbol may contain dots). */
function splitRowId(fieldId: string): { key: string; field: string } | null {
  const first = fieldId.indexOf('.');
  const last = fieldId.lastIndexOf('.');
  if (first < 0 || last <= first) return null;
  return { key: fieldId.slice(first + 1, last), field: fieldId.slice(last + 1) };
}

/** The lines that explain where the value of a field comes from. An unknown field gives no lines. */
export function explainField(
  result: OkCalcResult,
  fieldId: string,
  options: ExplainOptions = {},
): ExplainLine[] {
  const isCrypto = (sale: SaleDetail): boolean => sale.instrument.kind === 'crypto';
  if (fieldId.startsWith('app5.')) {
    return appendix5Lines(
      result.sales.filter((sale) => !isCrypto(sale)),
      fieldId.slice('app5.'.length),
    );
  }
  if (fieldId.startsWith('app5c.')) {
    return appendix5Lines(result.sales.filter(isCrypto), fieldId.slice('app5c.'.length));
  }
  if (fieldId === 'app3.total') return appendix3TotalLines(result);
  if (fieldId === 'app6.606.gross') {
    const { items, gross } = result.appendix6Other;
    return payoutLines(items, gross.value);
  }
  if (fieldId.startsWith('app6.')) return appendix6Lines(result, fieldId.slice(fieldId.lastIndexOf('.') + 1));
  const row = splitRowId(fieldId);
  if (row === null) return [];
  if (fieldId.startsWith('app3.')) {
    const group = result.appendix3.find((g) => g.id === row.key);
    if (group) return appendix3Lines(group, row.field);
    const code = result.appendix3.flatMap((g) => g.codes).find((c) => c.code === row.key);
    return code ? payoutLines(code.items, code.gross.value) : [];
  }
  if (fieldId.startsWith('app8p1.')) {
    const holding = result.appendix8Part1.find((h) => h.instrumentKey === row.key);
    return holding ? holdingLines(holding, row.field, options) : [];
  }
  if (fieldId.startsWith('app8p3.')) {
    const dividend = result.appendix8Part3.find((d) => d.instrumentKey === row.key);
    return dividend ? dividendLines(dividend, row.field, options) : [];
  }
  if (fieldId.startsWith('app9p2.')) {
    const credit = result.appendix9Part2.find((r) => r.country === row.key);
    return credit ? interestCreditLines(credit, row.field, options) : [];
  }
  return [];
}
