import { dec } from '../core/decimal';
import type { BrokerEvent, Instrument, SourceRef } from '../core/events';
import type { OpenQuestionUse } from '../tax/bg/results';
import type { TransferAnswer, UserAnswers } from './types';

/** A deposit may arrive at most this long after its withdrawal. */
const MAX_DELAY_MS = 72 * 60 * 60 * 1000;
/** Without a stated network fee, the deposit may be at most this share smaller than the withdrawal. */
const FEE_TOLERANCE = '0.01';

/**
 * A withdrawal in one loaded file and a deposit in another that look like the same coins moved between the user's
 * own accounts (OPEN QUESTION: crypto-transfer-match). The user confirms or separates each pair in the check step.
 */
export interface TransferCandidate {
  id: string;
  coin: Instrument;
  outEventId: string;
  inEventId: string;
  outTime: string;
  inTime: string;
  outQuantity: string;
  inQuantity: string;
  outSource: SourceRef;
  inSource: SourceRef;
}

const timeOf = (e: BrokerEvent): number => (/T/.test(e.time) ? Date.parse(e.time) : Number.NaN);
const isCryptoTransfer = (e: BrokerEvent, type: 'TRANSFER_OUT' | 'TRANSFER_IN'): boolean =>
  e.type === type && e.instrument?.kind === 'crypto' && e.quantity !== undefined;

function fits(out: BrokerEvent, deposit: BrokerEvent): boolean {
  if (out.instrument?.symbol !== deposit.instrument?.symbol) return false;
  if (out.source.broker === deposit.source.broker && out.source.file === deposit.source.file) return false;
  const delay = timeOf(deposit) - timeOf(out);
  if (!(delay >= 0 && delay <= MAX_DELAY_MS)) return false;
  const sent = dec(out.quantity as string);
  const received = dec(deposit.quantity as string);
  if (received.greaterThan(sent) || !received.greaterThan(0)) return false;
  const lowest =
    out.networkFee !== undefined ? sent.minus(dec(out.networkFee)) : sent.minus(sent.times(FEE_TOLERANCE));
  return received.greaterThanOrEqualTo(lowest);
}

/** Pairs that are the only candidate on both sides; anything less clear stays unpaired. Pure. */
export function findTransferCandidates(events: BrokerEvent[]): TransferCandidate[] {
  const outs = events.filter((e) => isCryptoTransfer(e, 'TRANSFER_OUT'));
  const ins = events.filter((e) => isCryptoTransfer(e, 'TRANSFER_IN'));
  const candidates: TransferCandidate[] = [];
  for (const out of outs) {
    const matches = ins.filter((deposit) => fits(out, deposit));
    const [deposit] = matches;
    if (matches.length !== 1 || !deposit) continue;
    if (outs.filter((other) => fits(other, deposit)).length !== 1) continue;
    candidates.push({
      id: `${out.id}|${deposit.id}`,
      coin: out.instrument as Instrument,
      outEventId: out.id,
      inEventId: deposit.id,
      outTime: out.time,
      inTime: deposit.time,
      outQuantity: out.quantity as string,
      inQuantity: deposit.quantity as string,
      outSource: out.source,
      inSource: deposit.source,
    });
  }
  return candidates.sort((a, b) => (a.outTime < b.outTime ? -1 : a.outTime > b.outTime ? 1 : 0));
}

export function unansweredTransfers(
  candidates: TransferCandidate[],
  answers: UserAnswers,
): TransferCandidate[] {
  return candidates.filter((c) => answers.transfers?.[c.id] === undefined);
}

/**
 * "same-coins": the withdrawal and the deposit become one INTERNAL_TRANSFER (nothing changes for tax, the pool is
 * one per coin across all files) plus a NETWORK_FEE for the coins lost on the way. "separate": both stay, the
 * withdrawal reduces the holding (`crypto-transfer-out`) and the deposit needs its cost. Pure.
 */
export function applyTransfers(
  events: BrokerEvent[],
  candidates: TransferCandidate[],
  answers: UserAnswers,
): BrokerEvent[] {
  const paired = candidates.filter((c) => answers.transfers?.[c.id] === 'same-coins');
  if (paired.length === 0) return events;
  const dropped = new Set(paired.flatMap((c) => [c.outEventId, c.inEventId]));
  const result = events.filter((e) => !dropped.has(e.id));
  for (const c of paired) {
    result.push({
      id: `transfer:${c.id}`,
      source: c.outSource,
      type: 'INTERNAL_TRANSFER',
      time: c.outTime,
      instrument: c.coin,
      quantity: c.inQuantity,
    });
    const fee = dec(c.outQuantity).minus(dec(c.inQuantity));
    if (fee.greaterThan(0)) {
      result.push({
        id: `transfer-fee:${c.id}`,
        source: c.outSource,
        type: 'NETWORK_FEE',
        time: c.outTime,
        instrument: c.coin,
        quantity: fee.toFixed(),
      });
    }
  }
  return result;
}

/** What the user chose, as open-question uses for the results page. */
export function transferUses(candidates: TransferCandidate[], answers: UserAnswers): OpenQuestionUse[] {
  const uses: OpenQuestionUse[] = [];
  for (const option of ['same-coins', 'separate'] as const satisfies TransferAnswer[]) {
    const chosen = candidates.filter((c) => answers.transfers?.[c.id] === option);
    if (chosen.length === 0) continue;
    uses.push({
      id: 'crypto-transfer-match',
      option,
      eventIds: chosen.flatMap((c) =>
        option === 'same-coins' ? [`transfer:${c.id}`] : [c.outEventId, c.inEventId],
      ),
    });
  }
  return uses;
}
