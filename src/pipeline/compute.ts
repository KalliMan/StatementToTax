import type { Issue } from '../core/issues';
import { loadRateTable } from '../rates/loadRates';
import { calculate, requiredRates } from '../tax/bg/calculate';
import type { IssuerTable } from '../reference/issuerCountries';
import type { CalcOptions } from '../tax/bg/results';
import { enrich, instrumentsNeedingCountry } from './enrich';
import { applyMigrations, migrationUses, unansweredMigrations } from './migrations';
import { applyPayoutKinds, payoutQuestions, unansweredPayouts } from './payouts';
import { mergeOpenQuestionUses } from './prepare';
import { resolveSecurities } from './securities';
import { applyTransfers, transferUses, unansweredTransfers } from './transfers';
import { valueCryptoAmounts } from '../tax/bg/valueCrypto';
import type {
  ComputeOutcome,
  CryptoQuestions,
  PayoutQuestions,
  PreparedInput,
  SecurityInfo,
  UserAnswers,
} from './types';

const hasBlocking = (issues: Issue[]): boolean => issues.some((i) => i.severity === 'blocking');

/** Enriches the events, asks for missing countries (with suggestions from `issuerTable` and ISINs), loads the shipped BNB rates and runs the engine. */
export async function compute(
  prepared: PreparedInput,
  answers: UserAnswers,
  options?: CalcOptions,
  issuerTable?: IssuerTable,
): Promise<ComputeOutcome> {
  if (hasBlocking(prepared.issues)) return { status: 'blocked', issues: prepared.issues };

  const migrationQuestions = prepared.migrationCandidates ?? [];
  const transferQuestions = prepared.transferCandidates ?? [];
  const paired = applyTransfers(prepared.events, transferQuestions, answers);
  const migrated = applyMigrations(paired, migrationQuestions, answers);
  // Coin-priced amounts become fiat (stablecoins at par, the rest from the user's answers) before anything else.
  const valued = valueCryptoAmounts(migrated, answers.cryptoValues);
  const events = valued.events;
  const valueQuestions = valued.questions;
  const crypto: CryptoQuestions = {
    ...(migrationQuestions.length > 0 ? { migrationQuestions } : {}),
    ...(transferQuestions.length > 0 ? { transferQuestions } : {}),
    ...(valueQuestions.length > 0 ? { valueQuestions } : {}),
  };
  const payoutAsked = payoutQuestions(events, prepared.taxYear);
  const payouts: PayoutQuestions = payoutAsked.length > 0 ? { payoutQuestions: payoutAsked } : {};
  // Which rows of which files are the same security; everything after this step relies on the answer.
  const resolved = resolveSecurities(events, prepared.instruments, answers);
  const security: SecurityInfo = {
    ...(resolved.questions.length > 0 ? { securityQuestions: resolved.questions } : {}),
    // The join block needs two to join, or a join to undo.
    ...(resolved.securities.length > 1 || resolved.joins.length > 0
      ? { securities: resolved.securities }
      : {}),
    ...(resolved.joins.length > 0 ? { joins: resolved.joins } : {}),
  };
  if (resolved.unanswered.length > 0) {
    return { status: 'needs-input', countryQuestions: [], ...crypto, ...payouts, ...security };
  }
  if (hasBlocking(resolved.issues)) {
    return { status: 'blocked', issues: [...prepared.issues, ...resolved.issues], ...security };
  }
  const enriched = enrich(resolved.events, resolved.instruments, answers);
  if (hasBlocking(enriched.issues)) {
    return { status: 'blocked', issues: [...prepared.issues, ...enriched.issues], ...security };
  }

  // The questions do not depend on the answers: an answer never removes its question, so the user can see and
  // change it. They come from the events as the files alone give them.
  const unanswered = enrich(resolved.events, resolved.instruments, { countries: {} });
  const countryQuestions = instrumentsNeedingCountry(unanswered.events, prepared.taxYear, issuerTable);
  // Still open: a question the answers (valid ones only) do not settle.
  // Every crypto question must be answered (a default is shown preselected, but the user confirms it).
  if (
    instrumentsNeedingCountry(enriched.events, prepared.taxYear).length > 0 ||
    unansweredMigrations(migrationQuestions, answers).length > 0 ||
    unansweredTransfers(transferQuestions, answers).length > 0 ||
    valued.unanswered.length > 0 ||
    unansweredPayouts(payoutAsked, answers).length > 0
  ) {
    return { status: 'needs-input', countryQuestions, ...crypto, ...payouts, ...security };
  }

  const rates = await loadRateTable(requiredRates(enriched.events, prepared.taxYear));
  const warnings = [...prepared.issues, ...enriched.issues].filter((i) => i.severity === 'warning');
  const answered = applyPayoutKinds(enriched.events, answers);
  const result = calculate({ events: answered, taxYear: prepared.taxYear, rates, options });
  if (result.status === 'blocked') {
    return { status: 'blocked', issues: [...result.issues, ...warnings], ...security };
  }
  return {
    status: 'ok',
    result: {
      ...result,
      openQuestionsUsed: mergeOpenQuestionUses(
        result.openQuestionsUsed.filter((use) => use.id !== 'crypto-token-migration'),
        prepared.openQuestionUses,
        migrationUses(migrationQuestions, answers),
        transferUses(transferQuestions, answers),
        valued.uses,
      ),
    },
    issues: [...result.issues, ...warnings],
    countryQuestions,
    ...crypto,
    ...payouts,
    ...security,
  };
}
