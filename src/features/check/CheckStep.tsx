import { IssueList } from '../../components/IssueList';
import { WizardFooter } from '../../components/WizardFooter';
import { YearNotice } from '../../components/YearNotice';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { canAdvance } from '../../contexts/wizard/WizardReducer';
import { format } from '../../i18n/format';
import { CountryForm } from './CountryForm';
import { CryptoHoldings } from './CryptoHoldings';
import { CryptoValueForm } from './CryptoValueForm';
import { MigrationForm } from './MigrationForm';
import { PayoutKindForm } from './PayoutKindForm';
import { SameSecurityForm } from './SameSecurityForm';
import { SecurityForm } from './SecurityForm';
import { TransferForm } from './TransferForm';
import { holdingsAtYearEnd } from './holdingsAtYearEnd';
import { YearEndHoldings } from './YearEndHoldings';
import { useCalculation } from './useCalculation';
import './check.css';

export function CheckStep() {
  const { m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();
  const {
    calculating,
    error,
    outcome,
    countryQuestions,
    migrationQuestions,
    transferQuestions,
    valueQuestions,
    payoutQuestions,
    securityQuestions,
    securities,
    joins,
  } = useCalculation();
  // Under "ok" the holdings table has a picker for every share it lists; the form keeps only the questions that
  // have no row there (for example a dividend-only payer), so no share is asked twice.
  const inTable =
    outcome?.status === 'ok'
      ? new Set(holdingsAtYearEnd(outcome.result.appendix8Part1).map((h) => h.symbol.toUpperCase()))
      : new Set<string>();
  const formQuestions = countryQuestions.filter((q) => !inTable.has(q.symbol.toUpperCase()));
  // With nothing but payouts there are no shares to check, so the holdings table would only confuse.
  const payoutsOnly = state.prepared?.events.every((e) => e.type === 'PAYOUT') === true;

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

        {/* Above the list of problems: the answer here can be what resolves one of them. */}
        {securityQuestions.length > 0 ? <SecurityForm questions={securityQuestions} /> : null}

        {outcome?.status === 'blocked' ? (
          <>
            <h3 className="check-subtitle">
              {format(m.check.blockedTitle, { count: outcome.issues.length })}
            </h3>
            <IssueList issues={outcome.issues} />
          </>
        ) : null}

        {migrationQuestions.length > 0 ? <MigrationForm questions={migrationQuestions} /> : null}

        {transferQuestions.length > 0 ? <TransferForm questions={transferQuestions} /> : null}

        {valueQuestions.length > 0 ? <CryptoValueForm questions={valueQuestions} /> : null}

        {formQuestions.length > 0 ? <CountryForm questions={formQuestions} /> : null}

        {payoutQuestions.length > 0 ? <PayoutKindForm questions={payoutQuestions} /> : null}

        {securities.length > 0 ? <SameSecurityForm securities={securities} joins={joins} /> : null}

        {outcome?.status === 'ok' ? (
          <>
            <p className="check-ok">{m.check.allGood}</p>
            <YearNotice />
            {payoutsOnly ? null : (
              <YearEndHoldings rows={outcome.result.appendix8Part1} year={outcome.result.taxYear} />
            )}
            <CryptoHoldings rows={outcome.result.cryptoHoldings} year={outcome.result.taxYear} />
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
