import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { blockTitle, displayValue } from './fieldText';
import type { ResultSection } from '../../lib/resultSections';
import { useFieldActions } from './useFieldActions';

/** One section of the NAP form: a block per row, a line per field with its value and a Copy button. */
export function FormMirror({ section }: { section: ResultSection }) {
  const { lang, m } = useLanguageContext();
  const { state } = useWizardContext();
  const { toggleCopy, copyFailed, showExplanation, selectField } = useFieldActions();
  const { headings } = m.results;
  const code = section.blocks
    .flatMap((block) => (block.titleParams.code === undefined ? [] : [block.titleParams.code]))
    .join(', ');

  const heading = {
    app3: [headings.app3, format(headings.app3Sub, { code })],
    app5: [headings.app5, format(headings.app5Sub, { code })],
    app6: [headings.app6, format(headings.app6Sub, { code })],
    app8p1: [headings.app8p1, format(headings.app8p1Sub, { year: config.taxYear })],
    app8p3: [headings.app8p3, headings.app8p3Sub],
    app9p2: [headings.app9p2, headings.app9p2Sub],
  }[section.id];

  return (
    <div className="form-mirror">
      <div className="form-header">
        <h2 className="form-header-title">{heading[0]}</h2>
        <p className="form-header-sub">{heading[1]}</p>
      </div>
      <p className="form-notice">{format(m.results.formNotice, { year: config.taxYear })}</p>

      {section.blocks.length === 0 ? <p className="form-empty">{m.results.emptySection}</p> : null}

      {section.blocks.map((block) => (
        <div key={block.id} className="form-block">
          <h3 className="form-block-title">{blockTitle(section.id, block, m)}</h3>
          {block.fields.map((field) => {
            const entered = state.entered[field.id] === true;
            const selected = state.selectedFieldId === field.id;
            // A ticker can hold spaces, and aria-describedby is a space-separated list.
            const labelId = `label-${field.id.replace(/\s/g, '_')}`;
            return (
              <div key={field.id} className={`field-row${selected ? ' is-selected' : ''}`}>
                <span id={labelId} className="field-label">
                  {m.results.fields[field.labelKey]}
                </span>
                <div className="field-controls">
                  <button
                    type="button"
                    className="field-value"
                    aria-pressed={selected}
                    aria-describedby={labelId}
                    onClick={() => selectField(field.id)}
                  >
                    {displayValue(field, m, lang)}
                  </button>
                  <button
                    type="button"
                    className={`copy-button${entered ? ' is-entered' : ''}`}
                    aria-pressed={entered}
                    aria-describedby={labelId}
                    onClick={() => void toggleCopy(field)}
                  >
                    {entered ? m.results.entered : m.results.copy}
                  </button>
                  <button
                    type="button"
                    className="show-how-button"
                    aria-describedby={labelId}
                    onClick={() => showExplanation(field.id)}
                  >
                    {m.results.showHow}
                  </button>
                </div>
                {copyFailed[field.id] ? (
                  <p className="copy-failed" role="status">
                    {m.results.copyFailed}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
