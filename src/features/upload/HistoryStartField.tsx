import { useState } from 'react';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';

/** The optional start of one broker's history: its rows before this date are not read. */
export function HistoryStartField({ brokerId, brokerName }: { brokerId: string; brokerName: string }) {
  const { m } = useLanguageContext();
  const { state, setHistoryStart } = useWizardContext();
  const stored = state.historyStart[brokerId] ?? '';
  // What the user typed: a date that is too late is shown with its error but never stored.
  const [typed, setTyped] = useState(stored);
  const [tooLate, setTooLate] = useState(false);
  const t = m.historyStart;
  const inputId = `history-start-${brokerId}`;
  const errorId = `${inputId}-error`;

  const onChange = (value: string) => {
    setTyped(value);
    if (value === '') {
      setTooLate(false);
      setHistoryStart(brokerId, null);
    } else if (value >= `${config.taxYear}-01-01`) {
      setTooLate(true);
    } else {
      setTooLate(false);
      setHistoryStart(brokerId, value);
    }
  };

  return (
    <section className="history-start" aria-labelledby={`${inputId}-title`}>
      <h3 id={`${inputId}-title`} className="history-start-title">
        {brokerName}: {t.title}
      </h3>
      <p className="history-start-hint">{t.hint}</p>
      <div className="history-start-row">
        <label htmlFor={inputId}>{t.label}</label>
        <input
          id={inputId}
          type="date"
          className="history-start-input"
          value={typed}
          aria-invalid={tooLate ? true : undefined}
          aria-describedby={tooLate ? errorId : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {typed !== '' ? (
          <button type="button" className="file-remove" onClick={() => onChange('')}>
            {t.remove}
          </button>
        ) : null}
      </div>
      {tooLate ? (
        <p id={errorId} className="history-start-error" role="alert">
          {format(t.errorTooLate, { year: config.taxYear })}
        </p>
      ) : null}
    </section>
  );
}
