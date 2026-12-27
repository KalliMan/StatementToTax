import type { Messages } from '../i18n/bg';
import type { CalcResult } from '../tax/bg/results';

export type OkCalcResult = Extract<CalcResult, { status: 'ok' }>;

export type ResultSectionId = 'app3' | 'app5' | 'app6' | 'app8p1' | 'app8p3' | 'app9p2';
/** In the order of the form's appendices. */
export const resultSectionIds: readonly ResultSectionId[] = [
  'app3',
  'app5',
  'app6',
  'app8p1',
  'app8p3',
  'app9p2',
];

export type FieldLabelKey = keyof Messages['results']['fields'];
export type FieldValueKey = keyof Messages['results']['values'];

export interface ResultField {
  id: string; // stable, e.g. 'app5.salePrice', 'app8p1.US0378331005.costEur'
  labelKey: FieldLabelKey; // key into m.results.fields
  value: string; // engine string (decimal with '.', ISO date, ISO country, code); for a valueKey field, the key itself
  kind: 'amount' | 'quantity' | 'date' | 'country' | 'text';
  currency?: string; // shown next to an amount that is not in euro
  valueKey?: FieldValueKey; // text that comes from m.results.values (the text depends on the language)
}

export interface ResultBlock {
  id: string;
  titleParams: Record<string, string>; // app3, app5 and app6: { code } (app3 also { percent }, or none for its total); others: { n, name }
  fields: ResultField[];
}

export interface ResultSection {
  id: ResultSectionId;
  blocks: ResultBlock[];
}

const amount = (id: string, labelKey: FieldLabelKey, value: string, currency?: string): ResultField => ({
  id,
  labelKey,
  value,
  kind: 'amount',
  ...(currency === undefined ? {} : { currency }),
});

const text = (id: string, labelKey: FieldLabelKey, value: string): ResultField => ({
  id,
  labelKey,
  value,
  kind: 'text',
});

/** Turns the engine's result into the rows and fields of the NAP form. */
export function buildSections(result: OkCalcResult): ResultSection[] {
  // Appendix 5, Table 2: row code 508 (shares, ETFs) and row code 5082 (crypto). Each row only when it has sales,
  // except that a result without any sale keeps the empty 508 row.
  const isCryptoSale = (instrument: { kind?: string }): boolean => instrument.kind === 'crypto';
  const cryptoSales = result.sales.filter((sale) => isCryptoSale(sale.instrument)).length;
  const row5 = (table: OkCalcResult['appendix5'], idPrefix: string): ResultBlock => ({
    id: idPrefix,
    titleParams: { code: table.code },
    fields: [
      amount(`${idPrefix}.salePrice`, 'salePrice', table.salePrice.value),
      amount(`${idPrefix}.acquisitionCost`, 'acquisitionCost', table.acquisitionCost.value),
      amount(`${idPrefix}.profit`, 'profit', table.profit.value),
      amount(`${idPrefix}.loss`, 'loss', table.loss.value),
    ],
  });
  const app5: ResultSection = {
    id: 'app5',
    blocks: [
      ...(result.sales.length - cryptoSales > 0 || cryptoSales === 0 ? [row5(result.appendix5, 'app5')] : []),
      ...(cryptoSales > 0 ? [row5(result.appendix5Crypto, 'app5c')] : []),
    ],
  };

  // Appendix 3, Part I, as the form has it: row 1 per code, rows 3 to 5 per group of flat expenses, then row 6.
  const app3: ResultSection = {
    id: 'app3',
    blocks:
      result.appendix3.length === 0
        ? []
        : [
            ...result.appendix3.flatMap((group): ResultBlock[] => {
              const base = `app3.${group.id}`;
              return [
                ...group.codes.map(({ code, gross }) => ({
                  id: `app3.${code}`,
                  titleParams: { code },
                  fields: [amount(`app3.${code}.gross`, 'app3Gross', gross.value)],
                })),
                {
                  id: base,
                  titleParams: { percent: group.id },
                  fields: [
                    amount(`${base}.gross`, 'app3Base', group.gross),
                    amount(`${base}.expenses`, 'app3Expenses', group.expenses),
                    amount(`${base}.taxable`, 'app3Taxable', group.taxable),
                  ],
                },
              ];
            }),
            {
              id: 'app3.total',
              titleParams: {},
              fields: [amount('app3.total', 'app3Total', result.appendix3Total)],
            },
          ],
  };

  // Appendix 6, Part I: code 603 (the sum of all taxable interest) and code 606 (payouts for ads).
  const { appendix6, appendix6Other } = result;
  const app6: ResultSection = {
    id: 'app6',
    blocks: [
      ...(appendix6.items.length === 0
        ? []
        : [
            {
              id: 'app6',
              titleParams: { code: appendix6.code },
              fields: [amount('app6.603.gross', 'interestGross', appendix6.gross.value)],
            },
          ]),
      ...(appendix6Other.items.length === 0
        ? []
        : [
            {
              id: 'app6.606',
              titleParams: { code: appendix6Other.code },
              fields: [amount('app6.606.gross', 'otherGross', appendix6Other.gross.value)],
            },
          ]),
    ],
  };

  const app8p1: ResultSection = {
    id: 'app8p1',
    blocks: result.appendix8Part1.map((h, index) => {
      const base = `app8p1.${h.instrumentKey}`;
      return {
        id: base,
        titleParams: {
          n: String(index + 1),
          name: h.instrument.name ? `${h.instrument.symbol} · ${h.instrument.name}` : h.instrument.symbol,
        },
        fields: [
          { id: `${base}.kind`, labelKey: 'kind', value: 'shares', kind: 'text', valueKey: 'shares' },
          { id: `${base}.country`, labelKey: 'country', value: h.country, kind: 'country' },
          { id: `${base}.quantity`, labelKey: 'quantity', value: h.quantity, kind: 'quantity' },
          {
            id: `${base}.acquisitionDate`,
            labelKey: 'acquisitionDate',
            value: h.acquisitionDate,
            kind: 'date',
          },
          amount(`${base}.costOriginal`, 'costOriginal', h.costOriginal.amount, h.costOriginal.currency),
          amount(`${base}.costEur`, 'costEur', h.costEur),
        ],
      };
    }),
  };

  const app8p3: ResultSection = {
    id: 'app8p3',
    blocks: result.appendix8Part3.map((d, index) => {
      const base = `app8p3.${d.instrumentKey}`;
      const payer = d.instrument.name ?? d.instrument.symbol;
      return {
        id: base,
        titleParams: { n: String(index + 1), name: payer },
        fields: [
          text(`${base}.payer`, 'payer', payer),
          { id: `${base}.country`, labelKey: 'country', value: d.country, kind: 'country' },
          text(`${base}.incomeCode`, 'incomeCode', d.incomeCode),
          text(`${base}.methodCode`, 'methodCode', d.methodCode),
          amount(`${base}.gross`, 'gross', d.gross),
          amount(`${base}.foreignTax`, 'foreignTax', d.foreignTax),
          amount(`${base}.bgTax`, 'bgTax', d.bgTax),
          amount(`${base}.allowedCredit`, 'allowedCredit', d.allowedCredit),
          amount(`${base}.taxDue`, 'taxDue', d.taxDue),
        ],
      };
    }),
  };

  // Appendix 9, Part II: one row per payer country, only interest with foreign tax withheld.
  const app9p2: ResultSection = {
    id: 'app9p2',
    blocks: result.appendix9Part2.map((row, index) => {
      const base = `app9p2.${row.country}`;
      const payers = [...new Set(row.items.map((item) => item.payer.name ?? item.payer.symbol))];
      return {
        id: base,
        titleParams: { n: String(index + 1), name: payers.join(', ') },
        fields: [
          { id: `${base}.country`, labelKey: 'country', value: row.country, kind: 'country' },
          text(`${base}.incomeCode`, 'incomeCode', row.incomeCode),
          text(`${base}.methodCode`, 'methodCode', row.methodCode),
          amount(`${base}.gross`, 'gross', row.gross),
          amount(`${base}.foreignTax`, 'foreignTax', row.foreignTax),
          amount(`${base}.bgTax`, 'bgTax', row.bgTax),
          amount(`${base}.allowedCredit`, 'allowedCredit', row.allowedCredit),
        ],
      };
    }),
  };

  return [app3, app5, app6, app8p1, app8p3, app9p2];
}

/** The sections the user needs: app5 only with sales, the others only with rows. Order kept. */
export function visibleSections(result: OkCalcResult, sections: ResultSection[]): ResultSection[] {
  return sections.filter((section) =>
    section.id === 'app5' ? result.sales.length > 0 : section.blocks.length > 0,
  );
}

/** The first field of the first section that has one, or null. */
export function firstFieldId(sections: ResultSection[]): string | null {
  for (const section of sections) {
    const field = section.blocks[0]?.fields[0];
    if (field) return field.id;
  }
  return null;
}

export function sectionFieldIds(section: ResultSection | undefined): string[] {
  return section ? section.blocks.flatMap((b) => b.fields.map((f) => f.id)) : [];
}

export function findField(sections: ResultSection[], fieldId: string | null): ResultField | undefined {
  if (fieldId === null) return undefined;
  for (const section of sections) {
    for (const block of section.blocks) {
      const field = block.fields.find((f) => f.id === fieldId);
      if (field) return field;
    }
  }
  return undefined;
}
