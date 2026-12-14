import type { Issue } from '../core/issues';
import { loadRateTable } from '../rates/loadRates';
import { calculate, requiredRates } from '../tax/bg/calculate';
import type { IssuerTable } from '../reference/issuerCountries';
import type { CalcOptions } from '../tax/bg/results';
import { enrich, instrumentsNeedingCountry } from './enrich';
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

  const enriched = enrich(prepared.events, prepared.instruments, answers);
  if (hasBlocking(enriched.issues)) {
    return { status: 'blocked', issues: [...prepared.issues, ...enriched.issues] };
  }

  const missingCountries = instrumentsNeedingCountry(enriched.events, prepared.taxYear, issuerTable);
  if (missingCountries.length > 0) return { status: 'needs-input', missingCountries };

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
      openQuestionsUsed: mergeOpenQuestionUses(result.openQuestionsUsed, prepared.openQuestionUses),
    },
    issues: [...result.issues, ...warnings],
  };
}
