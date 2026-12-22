import { useState } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { SEPARATE, type SecurityQuestion } from '../../pipeline';
import { brokerNames, securityLabel } from './securityLabel';

/**
 * One question per part of a ticker that may or may not be the same security as another one. A suggestion is only
 * preselected: the calculation waits until the user confirms.
 */
export function SecurityForm({ questions }: { questions: SecurityQuestion[] }) {
  const { m } = useLanguageContext();
  const { state, setSecurities } = useWizardContext();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const t = m.check;

  /** The value if the question offers it: an earlier answer may no longer fit. */
  const offered = (q: SecurityQuestion, value: string | undefined): string | undefined =>
    value === SEPARATE || q.targets.some((target) => target.key === value) ? value : undefined;
  const answerOf = (q: SecurityQuestion) => offered(q, state.answers.securities?.[q.id]);
  const current = (q: SecurityQuestion) => answerOf(q) ?? offered(q, picked[q.id]) ?? q.suggested;
  const unanswered = questions.filter((q) => answerOf(q) === undefined);
  const complete = unanswered.every((q) => current(q) !== undefined);

  const subject = ({ subject: s, reason }: SecurityQuestion): string => {
    const params = { symbol: s.symbol, brokers: brokerNames(s.brokers, m) };
    return reason === 'no-isin'
      ? format(t.securitySubjectNoIsin, params)
      : format(t.securitySubjectIsin, { ...params, isin: s.isin ?? '' });
  };

  return (
    <div className="country-form migration-form">
      <h3 className="country-form-title">{t.securitiesTitle}</h3>
      <p>{t.securitiesLead}</p>
      <ul className="country-list">
        {questions.map((q) => {
          const answered = answerOf(q) !== undefined;
          const options = [
            ...q.targets.map((target) => ({
              value: target.key,
              label: format(q.reason === 'no-isin' ? t.securitySame : t.securitySameNewIsin, {
                target: securityLabel(target, m),
              }),
            })),
            { value: SEPARATE, label: t.securitySeparate },
          ];
          return (
            <li key={q.id} className="country-row">
              <fieldset className="migration-pair">
                <legend className="country-label">{subject(q)}</legend>
                {options.map((option) => (
                  <label key={option.value} className="migration-option">
                    <input
                      type="radio"
                      name={`security-${q.id}`}
                      checked={current(q) === option.value}
                      onChange={() => {
                        setPicked((p) => ({ ...p, [q.id]: option.value }));
                        if (answered) setSecurities({ [q.id]: option.value });
                      }}
                    />{' '}
                    {option.label}
                  </label>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
      {unanswered.length > 0 ? (
        <button
          type="button"
          className="button button-primary"
          disabled={!complete}
          onClick={() =>
            setSecurities(Object.fromEntries(unanswered.map((q) => [q.id, current(q) as string])))
          }
        >
          {t.migrationConfirm}
        </button>
      ) : null}
    </div>
  );
}
