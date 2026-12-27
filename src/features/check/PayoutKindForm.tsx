import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { PAYOUT_KINDS } from '../../core/events';
import { format } from '../../i18n/format';
import { NAP_INFLUENCERS_URL } from '../../lib/links';
import type { PayoutQuestion } from '../../pipeline';

/**
 * One question per monetization tool: which kind of income its payouts are (OPEN QUESTION: creator-income-kind).
 * Nothing is preselected. Each question stays on screen with its answer, which can be changed.
 */
export function PayoutKindForm({ questions }: { questions: PayoutQuestion[] }) {
  const { m } = useLanguageContext();
  const { state, setPayoutKind } = useWizardContext();
  const t = m.check;

  return (
    <div className="country-form migration-form">
      <h3 className="country-form-title">{t.payoutsTitle}</h3>
      <p>{t.payoutsLead}</p>
      <p>
        <a href={NAP_INFLUENCERS_URL} target="_blank" rel="noopener noreferrer">
          {t.payoutsBrochure}
        </a>
      </p>
      <ul className="country-list">
        {questions.map((q) => (
          <li key={q.tool} className="country-row">
            <fieldset className="migration-pair">
              <legend className="country-label">
                {format(t.payoutQuestion, { tool: m.payoutTools[q.tool], count: q.count })}
              </legend>
              {PAYOUT_KINDS.map((kind) => {
                const id = `payout-${q.tool}-${kind}`;
                return (
                  <div key={kind} className="migration-option">
                    <input
                      type="radio"
                      id={id}
                      name={`payout-${q.tool}`}
                      aria-describedby={`${id}-when`}
                      checked={state.answers.payoutKinds?.[q.tool] === kind}
                      onChange={() => setPayoutKind(q.tool, kind)}
                    />{' '}
                    <label htmlFor={id}>{t.payoutKinds[kind].label}</label>
                    <p id={`${id}-when`} className="payout-kind-when">
                      {t.payoutKinds[kind].when}
                    </p>
                  </div>
                );
              })}
            </fieldset>
          </li>
        ))}
      </ul>
    </div>
  );
}
