import type { Issue } from '../core/issues';
import { loadRateTable } from '../rates/loadRates';
import { calculate, requiredRates } from '../tax/bg/calculate';
import type { IssuerTable } from '../reference/issuerCountries';
import type { CalcOptions } from '../tax/bg/results';
import { enrich, instrumentsNeedingCountry } from './enrich';
import { applyMigrations, migrationUses, unansweredMigrations } from './migrations';
import { mergeOpenQuestionUses } from './prepare';
import type { ComputeOutcome, PreparedInput, UserAnswers } from './types';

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
  const events = applyMigrations(prepared.events, migrationQuestions, answers);
  const enriched = enrich(events, prepared.instruments, answers);
  if (hasBlocking(enriched.issues)) {
    return { status: 'blocked', issues: [...prepared.issues, ...enriched.issues] };
  }

  // The questions do not depend on the answers: an answer never removes its question, so the user can see and
  // change it. They come from the events as the files alone give them.
  const unanswered = enrich(events, prepared.instruments, { countries: {} });
  const countryQuestions = instrumentsNeedingCountry(unanswered.events, prepared.taxYear, issuerTable);
  // Still open: a question the answers (valid ones only) do not settle.
  // Every possible token rename must be answered (the default is shown preselected, but the user confirms it).
  if (
    instrumentsNeedingCountry(enriched.events, prepared.taxYear).length > 0 ||
    unansweredMigrations(migrationQuestions, answers).length > 0
  ) {
    return {
      status: 'needs-input',
      countryQuestions,
      ...(migrationQuestions.length > 0 ? { migrationQuestions } : {}),
    };
  }

  const rates = await loadRateTable(requiredRates(enriched.events, prepared.taxYear));
  const warnings = [...prepared.issues, ...enriched.issues].filter((i) => i.severity === 'warning');
  const result = calculate({ events: enriched.events, taxYear: prepared.taxYear, rates, options });
  if (result.status === 'blocked') {
    return { status: 'blocked', issues: [...result.issues, ...warnings] };
  }
  return {
    status: 'ok',
    result: {
      ...result,
      openQuestionsUsed: mergeOpenQuestionUses(
        result.openQuestionsUsed.filter((use) => use.id !== 'crypto-token-migration'),
        prepared.openQuestionUses,
        migrationUses(migrationQuestions, answers),
      ),
    },
    issues: [...result.issues, ...warnings],
    countryQuestions,
    ...(migrationQuestions.length > 0 ? { migrationQuestions } : {}),
  };
}
