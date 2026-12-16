import type { MigrationCandidate } from '../brokers/types';
import type { BrokerEvent } from '../core/events';
import type { OpenQuestionUse } from '../tax/bg/results';
import type { MigrationAnswer, UserAnswers } from './types';

/** The candidates the user has not answered yet. */
export function unansweredMigrations(
  candidates: MigrationCandidate[],
  answers: UserAnswers,
): MigrationCandidate[] {
  return candidates.filter((c) => answers.migrations?.[c.id] === undefined);
}

/**
 * Applies the user's answers to the token-migration questions (OPEN QUESTION: crypto-token-migration). "rename"
 * replaces the Sell of the old coin and the Buy of the new one with one TOKEN_MIGRATION event: quantity and cost
 * move to the new ticker, no sale. "swap" leaves both events, a taxable sale. Pure.
 */
export function applyMigrations(
  events: BrokerEvent[],
  candidates: MigrationCandidate[],
  answers: UserAnswers,
): BrokerEvent[] {
  const renamed = candidates.filter((c) => answers.migrations?.[c.id] === 'rename');
  if (renamed.length === 0) return events;
  const dropped = new Set(renamed.flatMap((c) => [c.sellEventId, c.buyEventId]));
  const byId = new Map(events.map((e) => [e.id, e]));
  const result = events.filter((e) => !dropped.has(e.id));
  for (const c of renamed) {
    const sell = byId.get(c.sellEventId);
    if (!sell) continue; // the files changed since the question was asked
    result.push({
      id: `migration:${c.id}`,
      source: sell.source,
      type: 'TOKEN_MIGRATION',
      time: c.time,
      instrument: c.from,
      quantity: c.fromQuantity,
      migrateTo: { instrument: c.to, quantity: c.toQuantity },
    });
  }
  return result;
}

/** What the user chose, as open-question uses for the results page. */
export function migrationUses(candidates: MigrationCandidate[], answers: UserAnswers): OpenQuestionUse[] {
  const uses: OpenQuestionUse[] = [];
  for (const option of ['rename', 'swap'] as const satisfies MigrationAnswer[]) {
    const chosen = candidates.filter((c) => answers.migrations?.[c.id] === option);
    if (chosen.length === 0) continue;
    uses.push({
      id: 'crypto-token-migration',
      option,
      eventIds: chosen.flatMap((c) =>
        option === 'rename' ? [`migration:${c.id}`] : [c.sellEventId, c.buyEventId],
      ),
    });
  }
  return uses;
}
