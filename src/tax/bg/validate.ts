import { sofiaDate } from '../../core/dates';
import { dec } from '../../core/decimal';
import { PAYOUT_KINDS } from '../../core/events';
import type { BrokerEvent, Instrument, Money } from '../../core/events';
import type { Issue } from '../../core/issues';
import { sortEvents } from '../../core/order';
import type { DatedEvent } from '../../core/order';
import { instrumentLabel, isCrypto, issue } from './walk/common';

const UNSUPPORTED_TYPES = new Set(['CORPORATE_ACTION', 'TRANSFER_IN', 'TAX_ADJUSTMENT']);

function isDecimalString(s: string | undefined): s is string {
  return s !== undefined && /^-?\d+(\.\d+)?$/.test(s);
}

function isPositive(s: string | undefined): boolean {
  return isDecimalString(s) && dec(s).greaterThan(0);
}

function isValidMoney(m: Money | undefined): m is Money {
  return m !== undefined && isDecimalString(m.amount) && m.currency.trim() !== '';
}

/** Step 2 and 3: Sofia dates, stable ordering, validation. Returns only the events that passed validation. */
export function validate(events: BrokerEvent[], taxYear: number): { events: DatedEvent[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const dated: DatedEvent[] = [];
  for (const event of events) {
    let date: string;
    try {
      date = sofiaDate(event.time);
    } catch {
      issues.push(issue('blocking', 'missing-field', { field: 'time' }, event.source));
      continue;
    }
    dated.push({ event, date });
  }
  const valid: DatedEvent[] = [];
  const lastDay = `${taxYear}-12-31`;
  const firstDay = `${taxYear}-01-01`;
  for (const p of sortEvents(dated)) {
    const { event, date } = p;
    if (date > lastDay) {
      issues.push(issue('warning', 'event-after-tax-year', { date }, event.source));
      continue;
    }
    const before = issues.length;
    if (event.needsReview !== undefined) {
      issues.push(issue('blocking', 'event-needs-review', { reason: event.needsReview }, event.source));
    }
    // A transfer out of a crypto holding only reduces it (`crypto-transfer-out`); for anything else it is not understood.
    const unsupportedTransferOut = event.type === 'TRANSFER_OUT' && !isCrypto(event.instrument);
    const cryptoTransferIn = event.type === 'TRANSFER_IN' && isCrypto(event.instrument);
    if (cryptoTransferIn) {
      // Coins from outside the loaded files: their cost is unknown and never taken as 0. The pipeline pairs them with a
      // withdrawal or asks the user for the cost before the engine runs.
      issues.push(
        issue(
          'blocking',
          'crypto-transfer-in',
          {
            coin: instrumentLabel(event.instrument as Instrument),
            date,
            quantity: event.quantity ?? '',
          },
          event.source,
        ),
      );
    } else if (UNSUPPORTED_TYPES.has(event.type) || unsupportedTransferOut) {
      issues.push(issue('blocking', 'unsupported-event-type', { type: event.type }, event.source));
    }
    // A number of coins as a price must be valued in fiat before the engine (valueCrypto.ts); never guessed here.
    const unvalued = [event.gross, event.price, event.fees].find((m) => m?.asset === 'crypto');
    if (unvalued) {
      issues.push(
        issue(
          'blocking',
          'crypto-not-valued',
          { coin: unvalued.currency, quantity: unvalued.amount, date },
          event.source,
        ),
      );
    }
    for (const field of missingFields(event, date >= firstDay)) {
      issues.push(issue('blocking', 'missing-field', { field }, event.source));
    }
    if (issues.length === before) valid.push(p);
  }
  return { events: valid, issues };
}

/**
 * Fields that are required for the event type but absent or malformed. A sale before the tax year only reduces the
 * holding (its quantity is all the engine uses), so it needs no price.
 */
function missingFields(e: BrokerEvent, inTaxYear: boolean): string[] {
  const missing: string[] = [];
  const needInstrument = (): void => {
    if (!e.instrument || e.instrument.symbol.trim() === '') missing.push('instrument');
  };
  const optionalMoney = (field: 'gross' | 'price' | 'fees' | 'taxWithheld' | 'fmv'): void => {
    if (e[field] !== undefined && !isValidMoney(e[field])) missing.push(field);
  };
  switch (e.type) {
    case 'BUY':
    case 'SELL':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.gross === undefined && e.price === undefined && (e.type === 'BUY' || inTaxYear)) {
        missing.push('price');
      }
      optionalMoney('gross');
      optionalMoney('price');
      optionalMoney('fees');
      if (e.feeCoin !== undefined) {
        const valid =
          isPositive(e.feeCoin.quantity) &&
          isCrypto(e.feeCoin.instrument) &&
          isCrypto(e.instrument) &&
          e.feeCoin.instrument.symbol !== e.instrument?.symbol;
        if (!valid) missing.push('feeCoin');
      }
      break;
    case 'DIVIDEND':
      needInstrument();
      if (e.gross === undefined) missing.push('gross');
      if (e.taxWithheld === undefined) missing.push('taxWithheld');
      optionalMoney('gross');
      optionalMoney('taxWithheld');
      break;
    case 'INTEREST':
      // Interest before the tax year is ignored by the engine, so it is not checked.
      if (!inTaxYear) break;
      needInstrument();
      if (!isValidMoney(e.gross) || !dec(e.gross.amount).greaterThan(0)) missing.push('gross');
      if (e.taxWithheld !== undefined) {
        const taxOk =
          isValidMoney(e.taxWithheld) &&
          !dec(e.taxWithheld.amount).isNegative() &&
          isValidMoney(e.gross) &&
          e.taxWithheld.currency === e.gross.currency;
        if (!taxOk) missing.push('taxWithheld');
      }
      if (e.interestKind !== 'broker-cash' && e.interestKind !== 'securities-lending')
        missing.push('interestKind');
      break;
    case 'PAYOUT':
      // A backstop: the manual entry and the pipeline already give all of this. No instrument on purpose.
      if (!inTaxYear) break;
      if (!isValidMoney(e.gross) || !dec(e.gross.amount).greaterThan(0)) missing.push('gross');
      if (!e.payout || e.payout.kind === undefined || !PAYOUT_KINDS.includes(e.payout.kind))
        missing.push('kind');
      // Tax withheld abroad on such income is not supported: it must never be dropped in silence.
      if (e.taxWithheld !== undefined && !(isValidMoney(e.taxWithheld) && dec(e.taxWithheld.amount).isZero()))
        missing.push('taxWithheld');
      break;
    case 'VEST':
    case 'ESPP_PURCHASE':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.fmv === undefined) missing.push('fmv');
      optionalMoney('fmv');
      break;
    case 'REWARD':
    case 'TRANSFER_OUT':
    case 'NETWORK_FEE':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.type === 'NETWORK_FEE' && !isCrypto(e.instrument)) missing.push('instrument');
      break;
    case 'TOKEN_MIGRATION':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (!e.migrateTo || !isPositive(e.migrateTo.quantity) || e.migrateTo.instrument.symbol.trim() === '')
        missing.push('migrateTo');
      break;
    case 'SPLIT':
      needInstrument();
      if (e.splitRatio !== undefined) {
        if (!isPositive(e.splitRatio.from) || !isPositive(e.splitRatio.to)) missing.push('splitRatio');
      } else {
        if (!isPositive(e.quantityBefore)) missing.push('quantityBefore');
        if (!isPositive(e.quantityAfter)) missing.push('quantityAfter');
      }
      break;
    default:
      break;
  }
  return missing;
}
