import { Dec, dec, fmt2 } from '../../core/decimal';
import type { Messages } from '../../i18n/bg';
import { format } from '../../i18n/format';
import type { OkCalcResult, ResultSection } from './resultSections';

export type BeforeStartKey = keyof Messages['beforeStart']['items'];

export interface BeforeStartItem {
  id: BeforeStartKey;
  params: Record<string, string>; // template parameters; 'amount' is a 2-dp decimal string, formatted by the component
}

/** The checklist for these results, in display order. Pure. `m` only supplies the words "No." and "row" and the join. */
export function buildBeforeStart(
  result: OkCalcResult,
  sections: ResultSection[], // the visible sections
  taxYear: number,
  m: Messages,
): BeforeStartItem[] {
  const has = (id: ResultSection['id']) => sections.some((s) => s.id === id);
  const app5 = has('app5');
  const part3 = has('app8p3');
  const app8 = has('app8p1') || part3;
  const next = String(taxYear + 1);
  const year = String(taxYear);
  const join = (parts: string[]) => parts.join(m.beforeStart.listJoin);

  const appendices = [
    ...(app5 ? [format(m.beforeStart.appendixNo, { n: 5 })] : []),
    ...(app8 ? [format(m.beforeStart.appendixNo, { n: 8 })] : []),
  ];
  const rows = [
    ...(app5 ? [format(m.beforeStart.rowNo, { n: 5 })] : []),
    ...(app8 ? [format(m.beforeStart.rowNo, { n: 8 })] : []),
  ];

  const totalDue = result.appendix8Part3.reduce((sum, row) => sum.plus(dec(row.taxDue)), new Dec(0));
  const foreignTaxPaid = result.appendix8Part3.some((row) => dec(row.foreignTax).greaterThan(0));

  const items: BeforeStartItem[] = [
    { id: 'period', params: { year, next } },
    { id: 'markAppendices', params: { list: join(appendices) } },
    { id: 'rowsPart3', params: { rows: join(rows) } },
    { id: 'otherIncome', params: {} },
  ];
  if (app5) items.push({ id: 'app5Part2', params: {} });
  if (part3) items.push({ id: 'noApp9', params: {} });
  if (part3 && foreignTaxPaid) items.push({ id: 'proof', params: {} });
  if (part3 && totalDue.greaterThan(0))
    items.push({ id: 'app8Tax', params: { amount: fmt2(totalDue), next } });
  if (part3 && totalDue.isZero()) items.push({ id: 'app8NoTax', params: {} });
  items.push({ id: 'euro', params: { year } });
  return items;
}
