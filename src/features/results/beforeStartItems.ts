import { Dec, dec, fmt2 } from '../../core/decimal';
import type { Messages } from '../../i18n/bg';
import { format } from '../../i18n/format';
import { table2Totals } from './declaration/declarationLayout';
import type { OkCalcResult, ResultSection } from '../../lib/resultSections';

export type AppendixRow = '2' | '3' | '5' | '6' | '8' | '9';

export type BeforeStartKey = keyof Messages['beforeStart']['items'];

export interface BeforeStartItem {
  id: BeforeStartKey;
  params: Record<string, string>; // template parameters; 'amount' is a 2-dp decimal string, formatted by the component
  illustration?: 'mainPart3' | 'mainRow18' | 'app5Part2'; // a picture of the form part the item points at
  illustrationRows?: AppendixRow[]; // mainPart3: the rows of the main form's Part III that carry an X
}

/** The checklist for these results, in display order. Pure. `m` only supplies the words "No." and "row" and the join. */
export function buildBeforeStart(
  result: OkCalcResult,
  sections: ResultSection[], // the visible sections
  taxYear: number,
  m: Messages,
): BeforeStartItem[] {
  const has = (id: ResultSection['id']) => sections.some((s) => s.id === id);
  const app3 = has('app3');
  const app5 = has('app5');
  const app6 = has('app6');
  // Appendix 2 is not filled in by the tool, but the user has to attach it.
  const business = result.businessPayouts.length > 0;
  const payouts = business || app3 || result.appendix6Other.items.length > 0;
  const part3 = has('app8p3');
  const app8 = has('app8p1') || part3;
  const app9 = has('app9p2');
  const next = String(taxYear + 1);
  const year = String(taxYear);
  // "a and b", or "a, b and c" for three or more.
  const join = (parts: string[]) =>
    parts.length <= 2
      ? parts.join(m.beforeStart.listJoin)
      : `${parts.slice(0, -1).join(', ')}${m.beforeStart.listJoin}${parts.at(-1)}`;

  // Appendices in form order.
  const used: AppendixRow[] = [
    ...(business ? (['2'] as const) : []),
    ...(app3 ? (['3'] as const) : []),
    ...(app5 ? (['5'] as const) : []),
    ...(app6 ? (['6'] as const) : []),
    ...(app8 ? (['8'] as const) : []),
    ...(app9 ? (['9'] as const) : []),
  ];
  const appendices = used.map((n) => format(m.beforeStart.appendixNo, { n }));
  const rows = used.map((n) => format(m.beforeStart.rowNo, { n }));

  const totalDue = result.appendix8Part3.reduce((sum, row) => sum.plus(dec(row.taxDue)), new Dec(0));
  const foreignTaxPaid = result.appendix8Part3.some((row) => dec(row.foreignTax).greaterThan(0));
  const interestCredit = result.appendix9Part2.reduce(
    (sum, row) => sum.plus(dec(row.allowedCredit)),
    new Dec(0),
  );

  const items: BeforeStartItem[] = [
    // Appendix 2 has a later deadline than the rest, so the usual one is not stated as the only one.
    { id: business ? 'periodBusiness' : 'period', params: { year, next } },
    { id: 'markAppendices', params: { list: join(appendices) } },
    {
      id: 'rowsPart3',
      params: { rows: join(rows) },
      illustration: 'mainPart3',
      illustrationRows: used,
    },
    { id: 'otherIncome', params: {} },
  ];
  if (app3) items.push({ id: 'app3Other', params: {} });
  // Never "none is due": the tool does not know the facts these depend on.
  if (payouts) {
    items.push(
      { id: 'socialSecurity', params: {} },
      { id: 'vat', params: {} },
      { id: 'advanceTax', params: {} },
    );
  }
  if (app5) {
    items.push({
      id: 'app5Part2',
      params: { row7: fmt2(table2Totals(result).row7) },
      illustration: 'app5Part2',
    });
  }
  if (app6 && result.appendix6.items.length > 0)
    items.push({ id: 'app6Interest', params: { amount: result.appendix6.gross.value } });
  if (app6 && result.appendix6Other.items.length > 0)
    items.push({ id: 'app6Other', params: { amount: result.appendix6Other.gross.value } });
  if (app9) items.push({ id: 'app9Credit', params: { amount: fmt2(interestCredit) } });
  if (part3 && !app9) items.push({ id: 'noApp9', params: {} });
  if (part3 && foreignTaxPaid) items.push({ id: 'proof', params: {}, illustration: 'mainRow18' });
  if (app9) {
    items.push({
      id: 'proofInterest',
      params: {},
      ...(part3 && foreignTaxPaid ? {} : { illustration: 'mainRow18' as const }),
    });
  }
  if (part3 && totalDue.greaterThan(0))
    items.push({ id: 'app8Tax', params: { amount: fmt2(totalDue), next } });
  if (part3 && totalDue.isZero()) items.push({ id: 'app8NoTax', params: {} });
  items.push({ id: 'euro', params: { year } });
  return items;
}
