import { format } from '../../i18n/format';
import type { Messages } from '../../i18n/bg';
import type { SecurityRef } from '../../pipeline';

/** The broker names of a security, in the interface language. */
export function brokerNames(brokers: string[], m: Messages): string {
  return brokers.map((id) => m.brokers[id as keyof Messages['brokers']]?.name ?? id).join(', ');
}

/** 'ACME from Trading 212 (ISIN US…)': one security in a question or a list. */
export function securityLabel(ref: SecurityRef, m: Messages): string {
  const params = { symbol: ref.symbol, brokers: brokerNames(ref.brokers, m) };
  return ref.isin === undefined
    ? format(m.check.securityRef, params)
    : format(m.check.securityRefIsin, { ...params, isin: ref.isin });
}
