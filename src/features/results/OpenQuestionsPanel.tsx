import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { formatSignedAmount } from '../../lib/formatNumber';
import { impactLines, optionLabel } from './openQuestionImpact';
import type { OkCalcResult } from '../../lib/resultSections';

/** The open legal questions that affected the numbers, each with the choice the tool made. */
export function OpenQuestionsPanel({ result }: { result: OkCalcResult }) {
  const { lang, m } = useLanguageContext();
  if (result.openQuestionsUsed.length === 0) return null;
  const impacts = impactLines(result);

  return (
    <section className="open-questions" aria-labelledby="open-questions-title">
      <h2 id="open-questions-title" className="open-questions-title">
        {m.results.openQuestionsTitle}
      </h2>
      <ul className="open-questions-list">
        {result.openQuestionsUsed.map((use) => (
          <li key={`${use.id}|${use.option}`} className="open-question">
            <h3 className="open-question-title">{m.openQuestions[use.id].title}</h3>
            <p>{m.openQuestions[use.id].explanation}</p>
            <p className="open-question-choice">
              {format(m.results.choiceMade, { choice: optionLabel(use.option, m) })}
            </p>
            {use.id === 'leva-cost-rounding' && impacts.length > 0 ? (
              <ul className="open-question-impacts">
                {impacts.map((impact) => (
                  <li key={`${impact.policy}.${impact.fieldKey}`}>
                    {format(m.results.impactLine, {
                      policy: optionLabel(impact.policy, m),
                      field: m.results.fields[impact.fieldKey],
                      amount: formatSignedAmount(impact.amount, lang),
                    })}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
