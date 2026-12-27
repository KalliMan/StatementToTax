import { sofiaDate, yearOf } from '../core/dates';
import { PAYOUT_TOOLS } from '../core/events';
import type { BrokerEvent, PayoutTool } from '../core/events';
import type { UserAnswers } from './types';

/**
 * Which kind of income the payouts of one monetization tool are (OPEN QUESTION: creator-income-kind). Only the user
 * can say; nothing is preselected and nothing is suggested from the amounts.
 */
export interface PayoutQuestion {
  tool: PayoutTool;
  count: number; // payouts of this tool in the tax year
}

function inYear(e: BrokerEvent, taxYear: number): boolean {
  try {
    return yearOf(sofiaDate(e.time)) === taxYear;
  } catch {
    return false; // the engine reports an invalid time
  }
}

/** One question per tool that has payouts in the tax year, in a fixed order. Pure. */
export function payoutQuestions(events: BrokerEvent[], taxYear: number): PayoutQuestion[] {
  const payouts = events.filter((e) => e.type === 'PAYOUT' && inYear(e, taxYear));
  return PAYOUT_TOOLS.flatMap((tool) => {
    const count = payouts.filter((e) => e.payout?.tool === tool).length;
    return count > 0 ? [{ tool, count }] : [];
  });
}

export function unansweredPayouts(questions: PayoutQuestion[], answers: UserAnswers): PayoutQuestion[] {
  return questions.filter((q) => answers.payoutKinds?.[q.tool] === undefined);
}

/** Puts the user's answer on every payout of the tool. Pure. */
export function applyPayoutKinds(events: BrokerEvent[], answers: UserAnswers): BrokerEvent[] {
  return events.map((e) => {
    if (e.type !== 'PAYOUT' || !e.payout) return e;
    const kind = answers.payoutKinds?.[e.payout.tool];
    return kind === undefined ? e : { ...e, payout: { ...e.payout, kind } };
  });
}
