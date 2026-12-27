import { dec } from '../../core/decimal';
import { PAYOUT_TOOLS, type PayoutTool } from '../../core/events';
import { countryCodes } from '../../lib/countries';
import { manualCurrencies } from '../../rates/currencies';
import type {
  ManualDividend,
  ManualEntry,
  ManualEntryBase,
  ManualInstrumentKind,
  ManualKind,
  ManualLot,
  ManualPayout,
  ManualSale,
  ManualSplit,
} from './types';

/** Draft values come straight from the form inputs (strings). */
export type ManualDraft = Partial<
  Record<
    keyof ManualLot | keyof ManualSale | keyof ManualDividend | keyof ManualSplit | keyof ManualPayout,
    string
  >
> & { kind: ManualKind };

export type ManualFieldError = {
  field: string;
  key:
    | 'required'
    | 'invalidNumber'
    | 'mustBePositive'
    | 'taxAboveGross'
    | 'invalidIsin'
    | 'invalidDate'
    | 'afterTaxYear'
    | 'beforeTaxYear'
    | 'payoutTaxNotSupported'
    | 'unknownCurrency'
    | 'unknownCountry'
    | 'splitSame'
    | 'cryptoNoDividend';
};

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const NUMBER = /^-?\d+([.,]\d+)?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTRUMENT_KINDS: readonly string[] = [
  'share',
  'etf',
  'fund',
  'crypto',
] satisfies ManualInstrumentKind[];

/** Field names in form order, so that errors come in the order the user sees the fields. */
export const manualFieldOrder = [
  'label',
  'name',
  'isin',
  'country',
  'instrumentKind',
  'tool',
  'date',
  'currency',
  'quantity',
  'totalCost',
  'proceeds',
  'amount',
  'gross',
  'taxWithheld',
  'from',
  'to',
] as const;

function isRealDate(text: string): boolean {
  const match = DATE.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
  );
}

type Parsed = { value: string } | { error: ManualFieldError['key'] };

/** '123', '123.45' or '123,45' -> a plain decimal string with a dot. Not positive-checked. */
function parseNumber(text: string): Parsed {
  const trimmed = text.trim();
  if (trimmed === '') return { error: 'required' };
  if (!NUMBER.test(trimmed)) return { error: 'invalidNumber' };
  return { value: trimmed.replace(',', '.') };
}

/** Checks the draft and returns the entry, or every field error (as i18n keys). Pure. */
export function validateManualEntry(
  draft: ManualDraft,
  taxYear: number,
  id: string,
): { entry: ManualEntry } | { errors: ManualFieldError[] } {
  const errors: ManualFieldError[] = [];
  const fail = (field: string, key: ManualFieldError['key']): void => {
    errors.push({ field, key });
  };

  if (draft.kind === 'payout') return validatePayout(draft, taxYear, id);

  const label = (draft.label ?? '').trim();
  if (label === '') fail('label', 'required');

  if (draft.kind === 'split') return validateSplit(draft, label, taxYear, id, errors);

  const name = (draft.name ?? '').trim();

  const instrumentKind = (draft.instrumentKind ?? '').trim();
  if (!INSTRUMENT_KINDS.includes(instrumentKind)) fail('instrumentKind', 'required');
  // A coin has no issuer: no ISIN and no country. It is bought or sold, never pays a dividend here.
  const crypto = instrumentKind === 'crypto';
  if (crypto && draft.kind === 'dividend') fail('instrumentKind', 'cryptoNoDividend');

  const isin = crypto ? '' : (draft.isin ?? '').trim().toUpperCase();
  if (isin !== '' && !ISIN.test(isin)) fail('isin', 'invalidIsin');

  const country = crypto ? '' : (draft.country ?? '').trim();
  if (!crypto && !countryCodes.includes(country)) fail('country', 'unknownCountry');

  const date = (draft.date ?? '').trim();
  if (date === '') fail('date', 'required');
  else if (!isRealDate(date)) fail('date', 'invalidDate');
  else if (date > `${taxYear}-12-31`) fail('date', 'afterTaxYear');

  const currency = (draft.currency ?? '').trim();
  if (!manualCurrencies.includes(currency)) fail('currency', 'unknownCurrency');

  const positive = (field: string): string => {
    const parsed = parseNumber(draft[field as keyof ManualDraft] ?? '');
    if ('error' in parsed) {
      fail(field, parsed.error);
      return '';
    }
    if (!dec(parsed.value).gt(0)) {
      fail(field, 'mustBePositive');
      return '';
    }
    return parsed.value;
  };

  let amounts: Record<string, string> = {};
  switch (draft.kind) {
    case 'lot':
      amounts = { quantity: positive('quantity'), totalCost: positive('totalCost') };
      break;
    case 'sale':
      amounts = { quantity: positive('quantity'), proceeds: positive('proceeds') };
      break;
    case 'dividend': {
      const gross = positive('gross');
      let taxWithheld = '';
      const parsed = parseNumber(draft.taxWithheld ?? '');
      if ('error' in parsed) fail('taxWithheld', parsed.error);
      else if (dec(parsed.value).lt(0)) fail('taxWithheld', 'invalidNumber');
      else if (gross !== '' && dec(parsed.value).gt(dec(gross))) fail('taxWithheld', 'taxAboveGross');
      else taxWithheld = parsed.value;
      amounts = { gross, taxWithheld };
      break;
    }
  }

  if (errors.length > 0) {
    const rank = (field: string): number =>
      manualFieldOrder.indexOf(field as (typeof manualFieldOrder)[number]);
    return { errors: errors.sort((a, b) => rank(a.field) - rank(b.field)) };
  }

  const base: Omit<ManualEntryBase, 'kind'> = {
    id,
    label,
    country,
    instrumentKind: instrumentKind as ManualInstrumentKind,
    date,
    currency,
    ...(name !== '' ? { name } : {}),
    ...(isin !== '' ? { isin } : {}),
  };
  switch (draft.kind) {
    case 'lot':
      return { entry: { ...base, kind: 'lot', quantity: amounts.quantity!, totalCost: amounts.totalCost! } };
    case 'sale':
      return { entry: { ...base, kind: 'sale', quantity: amounts.quantity!, proceeds: amounts.proceeds! } };
    case 'dividend':
      return {
        entry: { ...base, kind: 'dividend', gross: amounts.gross!, taxWithheld: amounts.taxWithheld! },
      };
  }
}

/** A split has only a ticker, a date and the two numbers of the ratio. `errors` already holds the label error, if any. */
function validateSplit(
  draft: ManualDraft,
  label: string,
  taxYear: number,
  id: string,
  errors: ManualFieldError[],
): { entry: ManualSplit } | { errors: ManualFieldError[] } {
  const fail = (field: string, key: ManualFieldError['key']): void => {
    errors.push({ field, key });
  };
  const date = (draft.date ?? '').trim();
  if (date === '') fail('date', 'required');
  else if (!isRealDate(date)) fail('date', 'invalidDate');
  else if (date > `${taxYear}-12-31`) fail('date', 'afterTaxYear');

  const positive = (field: 'from' | 'to'): string => {
    const parsed = parseNumber(draft[field] ?? '');
    if ('error' in parsed) {
      fail(field, parsed.error);
      return '';
    }
    if (!dec(parsed.value).gt(0)) {
      fail(field, 'mustBePositive');
      return '';
    }
    return parsed.value;
  };
  const from = positive('from');
  const to = positive('to');
  if (from !== '' && to !== '' && dec(from).equals(dec(to))) fail('to', 'splitSame');

  if (errors.length > 0) {
    const rank = (field: string): number =>
      manualFieldOrder.indexOf(field as (typeof manualFieldOrder)[number]);
    return { errors: errors.sort((a, b) => rank(a.field) - rank(b.field)) };
  }
  return { entry: { id, kind: 'split', label, date, from, to } };
}

/**
 * A payout has no security: only the tool, the day the money arrived, the currency, the amount and the tax withheld.
 * Unlike other entries, the day must be in the tax year: a payout outside it is refused, never dropped.
 */
function validatePayout(
  draft: ManualDraft,
  taxYear: number,
  id: string,
): { entry: ManualPayout } | { errors: ManualFieldError[] } {
  // Checked in the order of the form fields, so the errors come in that order.
  const errors: ManualFieldError[] = [];
  const fail = (field: string, key: ManualFieldError['key']): void => {
    errors.push({ field, key });
  };
  const tool = (draft.tool ?? '').trim();
  if (!(PAYOUT_TOOLS as readonly string[]).includes(tool)) fail('tool', 'required');

  const date = (draft.date ?? '').trim();
  if (date === '') fail('date', 'required');
  else if (!isRealDate(date)) fail('date', 'invalidDate');
  else if (date < `${taxYear}-01-01`) fail('date', 'beforeTaxYear');
  else if (date > `${taxYear}-12-31`) fail('date', 'afterTaxYear');

  const currency = (draft.currency ?? '').trim();
  if (!manualCurrencies.includes(currency)) fail('currency', 'unknownCurrency');

  const amount = parseNumber(draft.amount ?? '');
  if ('error' in amount) fail('amount', amount.error);
  else if (!dec(amount.value).gt(0)) fail('amount', 'mustBePositive');

  const tax = parseNumber(draft.taxWithheld ?? '');
  if ('error' in tax) fail('taxWithheld', tax.error);
  else if (dec(tax.value).lt(0)) fail('taxWithheld', 'invalidNumber');
  else if (dec(tax.value).gt(0)) fail('taxWithheld', 'payoutTaxNotSupported');

  if (errors.length > 0 || 'error' in amount) return { errors };
  return {
    entry: {
      id,
      kind: 'payout',
      tool: tool as PayoutTool,
      date,
      currency,
      amount: amount.value,
      taxWithheld: '0',
    },
  };
}
