import type { Language } from '../../contexts/language/LanguageActionTypes';
import { format } from '../../i18n/format';
import type { Messages } from '../../i18n/bg';
import { formatDate } from '../../lib/formatDate';
import { formatAmount, formatPrecise, formatQuantity } from '../../lib/formatNumber';
import type { ExplainLine } from './explain';

const dateParams = new Set(['date', 'rateDate']);
const amountParams = new Set([
  'gross',
  'bgTax',
  'foreignTax',
  'credit',
  'due',
  'cost',
  'gain',
  'total',
  'expenses',
  'taxable',
]);
const preciseParams = new Set(['average', 'bgn', 'eur']);
const numberAsGivenParams = new Set(['amount', 'quantity', 'rate', 'fee', 'converted']);

function formatParam(line: ExplainLine, name: string, value: string, m: Messages, lang: Language): string {
  if (line.key === 'countrySource' && name === 'source') {
    return value === 'user' ? m.explain.countryFromUser : m.explain.countryFromFile;
  }
  if ((line.key === 'interest' || line.key === 'interestWithTax') && name === 'kind') {
    return value === 'securities-lending' ? m.explain.interestKindLending : m.explain.interestKindBrokerCash;
  }
  if (line.key === 'payout' && name === 'tool') return m.payoutTools[value as keyof Messages['payoutTools']];
  if (dateParams.has(name)) return formatDate(value);
  // The dividend, interest and payout lines show the amounts as the broker (or the user) wrote them.
  const asWritten = ['dividend', 'interest', 'interestWithTax', 'payout'].includes(line.key);
  if (asWritten && (name === 'gross' || name === 'tax')) return formatQuantity(value, lang);
  if (amountParams.has(name)) return formatAmount(value, lang);
  if (preciseParams.has(name)) return formatPrecise(value, lang);
  if (numberAsGivenParams.has(name)) return formatQuantity(value, lang);
  return value; // symbol, currency, unit, file, row, count
}

/** The sentence of an explanation line in the interface language, with its numbers and dates formatted. */
export function renderExplainLine(line: ExplainLine, m: Messages, lang: Language): string {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(line.params)) {
    values[name] = formatParam(line, name, value, m, lang);
  }
  return format(m.explain[line.key], values);
}
