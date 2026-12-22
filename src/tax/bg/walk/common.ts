import { dec } from '../../../core/decimal';
import type { BrokerEvent, Instrument, Money } from '../../../core/events';
import type { Issue, IssueCode } from '../../../core/issues';

export function issue(
  severity: Issue['severity'],
  code: IssueCode,
  params: Record<string, string>,
  source?: BrokerEvent['source'],
): Issue {
  return source ? { severity, code, source, params } : { severity, code, params };
}

export const isCrypto = (i: Instrument | undefined): boolean => i?.kind === 'crypto';

export function instrumentLabel(i: Instrument): string {
  if (isCrypto(i)) return i.name ?? i.symbol;
  // A ticker shared by several securities already ends with its ISIN.
  return i.isin && !i.symbol.endsWith(`(${i.isin})`) ? `${i.symbol} (${i.isin})` : i.symbol;
}

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isNonZero(m: Money | undefined): m is Money {
  return m !== undefined && !dec(m.amount).isZero();
}

// OPEN QUESTION: employee-share-cost
export function grossOf(e: BrokerEvent): Money {
  if (e.type === 'VEST' || e.type === 'ESPP_PURCHASE') {
    const fmv = e.fmv as Money;
    return {
      amount: dec(fmv.amount)
        .times(dec(e.quantity as string))
        .toFixed(),
      currency: fmv.currency,
    };
  }
  if (e.gross) return e.gross;
  const price = e.price as Money;
  return {
    amount: dec(price.amount)
      .times(dec(e.quantity as string))
      .toFixed(),
    currency: price.currency,
  };
}
