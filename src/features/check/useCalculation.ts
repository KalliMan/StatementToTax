import { useEffect, useState } from 'react';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { compute, type ComputeOutcome } from '../../pipeline';
import { loadIssuerCountries } from '../../reference/issuerCountries';

/**
 * Runs the calculation when the Check step is open and there is no up-to-date outcome: when the user comes to the
 * step, or after a file or a country answer changed (those clear the outcome).
 */
export function useCalculation() {
  const { state, calculationStarted, calculationFinished } = useWizardContext();
  const { prepared, answers, outcome } = state;
  const [error, setError] = useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = useState<ComputeOutcome | null>(outcome);
  if (outcome !== null && outcome !== lastOutcome) setLastOutcome(outcome);

  useEffect(() => {
    if (prepared === null || outcome !== null) return;
    let cancelled = false;
    calculationStarted();
    // The table only feeds the suggestions: if it cannot be loaded the form still works, with ISIN suggestions only.
    loadIssuerCountries()
      .catch(() => undefined)
      .then((issuerTable) => compute(prepared, answers, undefined, issuerTable))
      .then((result) => {
        if (cancelled) return;
        setError(null);
        calculationFinished(result);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [prepared, answers, outcome, calculationStarted, calculationFinished]);

  // Without an outcome the calculation is running or about to start (the effect below starts it).
  const calculating = prepared !== null && outcome === null && error === null;
  // While a country answer is being applied, the form or the holdings table stays on screen (so the picker the
  // user just used keeps its place).
  const shown =
    outcome ??
    (calculating && (lastOutcome?.status === 'needs-input' || lastOutcome?.status === 'ok')
      ? lastOutcome
      : null);
  // The country questions stay on screen, with their answers, also when everything is answered and while an
  // answer is being applied.
  const current = outcome ?? (calculating ? lastOutcome : null);
  const countryQuestions =
    current?.status === 'needs-input' || current?.status === 'ok' ? current.countryQuestions : [];
  const asked = current?.status === 'needs-input' || current?.status === 'ok' ? current : null;
  const migrationQuestions = asked?.migrationQuestions ?? [];
  const transferQuestions = asked?.transferQuestions ?? [];
  const valueQuestions = asked?.valueQuestions ?? [];
  const payoutQuestions = asked?.payoutQuestions ?? [];
  // Also after a blocked run, so that the answer or the join that led to it can be changed.
  const securityQuestions = current?.securityQuestions ?? [];
  const securities = current?.securities ?? [];
  const joins = current?.joins ?? [];
  return {
    calculating,
    error,
    outcome: shown,
    countryQuestions,
    migrationQuestions,
    transferQuestions,
    valueQuestions,
    payoutQuestions,
    securityQuestions,
    securities,
    joins,
  };
}
