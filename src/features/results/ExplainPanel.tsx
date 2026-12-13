import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { displayValue } from './fieldText';
import { explainField } from './explain';
import { renderExplainLine } from './renderExplain';
import type { OkCalcResult, ResultField } from './resultSections';

/** The side panel: where the selected field's number comes from. */
export function ExplainPanel({ result, field }: { result: OkCalcResult; field: ResultField | undefined }) {
  const { lang, m } = useLanguageContext();
  const { state } = useWizardContext();
  const lines = field
    ? explainField(result, field.id, { userCountrySymbols: Object.keys(state.answers.countries) })
    : [];

  return (
    <aside id="explain-panel" className="explain-panel" aria-labelledby="explain-title">
      <h2 id="explain-title" className="explain-title">
        {m.results.explainTitle}
      </h2>
      {field ? (
        <>
          <p className="explain-field">
            <span className="explain-field-label">{m.results.fields[field.labelKey]}</span>
            <span className="explain-field-value">{displayValue(field, m, lang)}</span>
          </p>
          <ul className="explain-lines">
            {lines.map((line, index) => (
              <li key={index} className={`explain-line explain-line-${line.key}`}>
                {renderExplainLine(line, m, lang)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </aside>
  );
}
