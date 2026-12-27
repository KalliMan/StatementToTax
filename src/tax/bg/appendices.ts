import { Dec, dec, fmt2, round2 } from '../../core/decimal';
import type {
  Appendix3Code,
  Appendix3Group,
  Appendix5Table2,
  Appendix6Interest,
  Appendix6Other,
  FieldValue,
  InterestItem,
  PayoutItem,
  SaleDetail,
} from './results';
import type { TaxYearRules } from './rules';
import type { PayoutKind } from '../../core/events';

export function buildAppendix5(sales: SaleDetail[], code: Appendix5Table2['code'] = '508'): Appendix5Table2 {
  const field = (pick: (s: SaleDetail) => Dec | undefined): FieldValue => {
    let total = new Dec(0);
    const contributors: string[] = [];
    for (const s of sales) {
      const v = pick(s);
      if (v !== undefined) {
        total = total.plus(v);
        contributors.push(s.eventId);
      }
    }
    return { value: fmt2(total), contributors };
  };
  return {
    code,
    salePrice: field((s) => dec(s.salePrice.eur)),
    acquisitionCost: field((s) => dec(s.cost.eur)),
    profit: field((s) => (dec(s.gain).greaterThan(0) ? dec(s.gain) : undefined)),
    loss: field((s) => (dec(s.gain).lessThan(0) ? dec(s.gain).abs() : undefined)),
  };
}

/** The full-precision euro amounts added up, then rounded to 2 decimals. */
function grossTotal(items: readonly { eventId: string; gross: { eur: string } }[]): FieldValue {
  let total = new Dec(0);
  const contributors: string[] = [];
  for (const item of items) {
    total = total.plus(dec(item.gross.eur));
    contributors.push(item.eventId);
  }
  return { value: fmt2(round2(total)), contributors };
}

export function buildAppendix6(items: InterestItem[]): Appendix6Interest {
  return { code: '603', gross: grossTotal(items), items };
}

type Payouts = readonly { kind: PayoutKind; item: PayoutItem }[];

const ofKind = (payouts: Payouts, kind: PayoutKind): PayoutItem[] =>
  payouts.filter((p) => p.kind === kind).map((p) => p.item);

/**
 * Appendix 3, Part I: row 1 per code, rows 3 to 5 per group of codes with the same flat expenses, and the sum of what
 * is left (row 6). Rows 7 to 10 are not calculated.
 */
export function buildAppendix3(
  payouts: Payouts,
  rules: TaxYearRules,
): { groups: Appendix3Group[]; total: string } {
  let total = new Dec(0);
  const groups: Appendix3Group[] = [];
  for (const { id, expenseRate, codes: rule } of rules.appendix3) {
    const codes: Appendix3Code[] = rule.flatMap(({ kind, code }) => {
      const items = ofKind(payouts, kind);
      return items.length > 0 ? [{ code, gross: grossTotal(items), items }] : [];
    });
    if (codes.length === 0) continue;
    const gross = codes.reduce((sum, c) => sum.plus(dec(c.gross.value)), new Dec(0));
    const expenses = round2(gross.times(expenseRate));
    const taxable = gross.minus(expenses);
    total = total.plus(taxable);
    groups.push({
      id,
      expenseRate,
      codes,
      gross: fmt2(gross),
      expenses: fmt2(expenses),
      taxable: fmt2(taxable),
    });
  }
  return { groups, total: fmt2(total) };
}

export function buildAppendix6Other(payouts: Payouts, rules: TaxYearRules): Appendix6Other {
  const items = ofKind(payouts, 'ads');
  return { code: rules.otherIncomeCode, gross: grossTotal(items), items };
}

export function businessPayoutsOf(payouts: Payouts): PayoutItem[] {
  return ofKind(payouts, 'business');
}
