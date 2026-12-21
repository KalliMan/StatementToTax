import { sofiaDate } from '../../core/dates';
import { dec } from '../../core/decimal';
import type { BrokerEvent, Money, SourceRef } from '../../core/events';
import { stablecoinPeg } from '../../core/stablecoins';
import type { OpenQuestionUse } from './results';

/** One side of a trade or a deposit, as shown to the user. */
export interface CoinAmount {
  coin: string;
  quantity: string;
}

/**
 * A euro value the files do not give and the tool never guesses: a coin-to-coin trade with no fiat or stablecoin
 * side (OPEN QUESTION: crypto-trade-value), or coins received from outside the loaded files (their cost).
 */
export interface CryptoValueQuestion {
  id: string; // the trade id, or the id of the deposit event
  kind: 'trade' | 'deposit';
  date: string; // Sofia date
  given: CoinAmount[]; // trade: the coins given (several for a dust conversion); deposit: empty
  received: CoinAmount[]; // trade: the coin received; deposit: the coins received
  sources: SourceRef[];
}

export interface ValuedEvents {
  events: BrokerEvent[];
  questions: CryptoValueQuestion[]; // every question, answered or not, in time order
  unanswered: string[]; // question ids still without a valid answer
  uses: OpenQuestionUse[];
}

const coinOf = (e: BrokerEvent): string => (e.instrument?.symbol ?? '').replace(/^CRYPTO:/, '');
const isCryptoMoney = (m: Money | undefined): m is Money => m?.asset === 'crypto';
const DECIMAL = /^\d+(\.\d+)?$/;

/** A user's answer as a decimal string, or undefined when it is not a valid euro amount for this question. */
function validAnswer(answer: string | undefined, kind: CryptoValueQuestion['kind']): string | undefined {
  if (answer === undefined || !DECIMAL.test(answer)) return undefined;
  // A deposit may truly have cost nothing (a gift), but only when the user says so; a trade always has a value.
  if (kind === 'trade' && !dec(answer).greaterThan(0)) return undefined;
  return answer;
}

/** A stablecoin amount at par (OPEN QUESTION: crypto-stablecoin-par); other money unchanged; undefined for a coin. */
function atPar(m: Money): Money | undefined {
  if (!isCryptoMoney(m)) return m;
  const peg = stablecoinPeg(m.currency);
  return peg === undefined ? undefined : { amount: m.amount, currency: peg };
}

/**
 * Turns every amount priced in coins into fiat, before the weighted average (step 14, decision 4):
 * (a) fiat amounts are left as they are; (b) a stablecoin counts at par with its currency; (c) anything else needs
 * the user's euro value for the whole trade, split between its legs in proportion to their counter amounts.
 * Unpaired crypto deposits need the user's euro cost and then become purchases. Pure.
 */
export function valueCryptoAmounts(events: BrokerEvent[], values: Record<string, string> = {}): ValuedEvents {
  const groupOf = (e: BrokerEvent): string => e.tradeId ?? e.id;
  const needsValue = (e: BrokerEvent): boolean =>
    (e.type === 'BUY' || e.type === 'SELL') && isCryptoMoney(e.gross) && atPar(e.gross) === undefined;

  // Trades with a coin-priced leg that no stablecoin values.
  const groups = new Map<string, BrokerEvent[]>();
  for (const e of events) {
    if (!needsValue(e)) continue;
    const key = groupOf(e);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const questions: CryptoValueQuestion[] = [];
  const shareOf = new Map<string, string>(); // event id -> euro gross
  const unanswered: string[] = [];
  const parIds: string[] = [];
  const valuedIds: string[] = [];

  for (const [id, legs] of groups) {
    const first = legs[0] as BrokerEvent;
    // The legs of the trade, also those valued otherwise (they are shown to the user, not changed).
    const all = events.filter((e) => (e.type === 'BUY' || e.type === 'SELL') && groupOf(e) === id);
    const amount = (e: BrokerEvent): CoinAmount => ({ coin: coinOf(e), quantity: e.quantity ?? '' });
    questions.push({
      id,
      kind: 'trade',
      date: sofiaDate(first.time),
      given: all.filter((e) => e.type === 'SELL').map(amount),
      received: all.filter((e) => e.type === 'BUY').map(amount),
      sources: all.map((e) => e.source),
    });
    const answer = validAnswer(values[id], 'trade');
    if (answer === undefined) {
      unanswered.push(id);
      continue;
    }
    // The whole trade is worth the answer; each leg's counter amount says its part of it.
    const buys = legs.filter((e) => e.type === 'BUY');
    const reference = (buys.length > 0 ? buys : legs).reduce(
      (sum, e) => sum.plus(dec((e.gross as Money).amount)),
      dec('0'),
    );
    for (const e of legs) {
      const part = reference.isZero()
        ? dec(answer)
        : dec(answer)
            .times(dec((e.gross as Money).amount))
            .div(reference);
      shareOf.set(e.id, part.toFixed());
      valuedIds.push(e.id);
    }
  }

  const out: BrokerEvent[] = [];
  for (const e of events) {
    if (e.type === 'TRANSFER_IN' && e.instrument?.kind === 'crypto') {
      questions.push({
        id: e.id,
        kind: 'deposit',
        date: sofiaDate(e.time),
        given: [],
        received: [{ coin: coinOf(e), quantity: e.quantity ?? '' }],
        sources: [e.source],
      });
      const answer = validAnswer(values[e.id], 'deposit');
      if (answer === undefined) {
        unanswered.push(e.id);
        out.push(e);
        continue;
      }
      out.push({ ...e, type: 'BUY', gross: { amount: answer, currency: 'EUR' } });
      valuedIds.push(e.id);
      continue;
    }
    const share = shareOf.get(e.id);
    if (share !== undefined) {
      out.push({ ...e, gross: { amount: share, currency: 'EUR' } });
      continue;
    }
    const gross = e.gross ? atPar(e.gross) : undefined;
    const fees = e.fees ? atPar(e.fees) : undefined;
    const price = e.price ? atPar(e.price) : undefined;
    const usedPar = [e.gross, e.fees, e.price].some((m) => isCryptoMoney(m) && atPar(m) !== undefined);
    if (!usedPar) {
      out.push(e);
      continue;
    }
    // A part still in coins (a fee in a coin that is not a stablecoin) stays marked; the engine stops on it.
    out.push({
      ...e,
      ...(e.gross ? { gross: gross ?? e.gross } : {}),
      ...(e.fees ? { fees: fees ?? e.fees } : {}),
      ...(e.price ? { price: price ?? e.price } : {}),
    });
    parIds.push(e.id);
  }

  questions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  const uses: OpenQuestionUse[] = [];
  if (parIds.length > 0) uses.push({ id: 'crypto-stablecoin-par', option: 'par-value', eventIds: parIds });
  if (valuedIds.length > 0)
    uses.push({ id: 'crypto-trade-value', option: 'value-given-by-user', eventIds: valuedIds });
  return { events: out, questions, unanswered, uses };
}
