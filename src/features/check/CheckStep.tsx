import { IssueList } from '../../components/IssueList';
import { WizardFooter } from '../../components/WizardFooter';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { canAdvance } from '../../contexts/wizard/WizardReducer';
import { format } from '../../i18n/format';
import { CountryForm } from './CountryForm';
import { YearEndHoldings } from './YearEndHoldings';
import { useCalculation } from './useCalculation';
import './check.css';

export function CheckStep() {
  const { m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();
  const { calculating, error, outcome, countryQuestions } = useCalculation();

  return (
    <section className="check" aria-labelledby="check-title">
      <h2 id="check-title" className="step-title">
        {m.check.title}
      </h2>
      <p className="step-lead">{m.check.lead}</p>

      <div aria-live="polite">
        {calculating ? <p className="check-status">{m.check.calculating}</p> : null}
        {error ? (
          <p className="check-error" role="alert">
            {format(m.check.failed, { message: error })}
          </p>
        ) : null}

        {outcome?.status === 'blocked' ? (
          <>
            <h3 className="check-subtitle">
              {format(m.check.blockedTitle, { count: outcome.issues.length })}
            </h3>
            <IssueList issues={outcome.issues} />
          </>
        ) : null}

        {countryQuestions.length > 0 ? <CountryForm questions={countryQuestions} /> : null}

        {outcome?.status === 'ok' ? (
          <>
            <p className="check-ok">{m.check.allGood}</p>
            <YearEndHoldings
              rows={outcome.result.appendix8Part1}
              year={outcome.result.taxYear}
              chosenSymbols={new Set(countryQuestions.map((q) => q.symbol.toUpperCase()))}
            />
            {outcome.issues.length > 0 ? (
              <>
                <h3 className="check-subtitle">{m.check.warningsTitle}</h3>
                <IssueList issues={outcome.issues} />
              </>
            ) : null}
          </>
        ) : null}
      </div>

      <WizardFooter onBack={() => goToStep(2)} onNext={() => goToStep(4)} nextDisabled={!canAdvance(state)} />
    </section>
  );
}
