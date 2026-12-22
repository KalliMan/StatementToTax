import { Dec, dec, fmt2, round2 } from '../../core/decimal';
import type { Appendix5Table2, Appendix6Interest, FieldValue, InterestItem, SaleDetail } from './results';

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

export function buildAppendix6(items: InterestItem[]): Appendix6Interest {
  let total = new Dec(0);
  const contributors: string[] = [];
  for (const item of items) {
    total = total.plus(dec(item.gross.eur));
    contributors.push(item.eventId);
  }
  return { code: '603', gross: { value: fmt2(round2(total)), contributors }, items };
}
