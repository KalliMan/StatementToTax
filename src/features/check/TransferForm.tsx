import { useState } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { formatQuantity } from '../../lib/formatNumber';
import type { TransferAnswer, TransferCandidate } from '../../pipeline';
import { sourceLabel } from './sourceLabel';

const coinOf = (symbol: string): string => symbol.replace(/^CRYPTO:/, '');

/**
 * One question per withdrawal and deposit that look like the same coins moved between the user's own accounts
 * (OPEN QUESTION: crypto-transfer-match). "Same coins" is preselected; the calculation waits until the user confirms.
 */
export function TransferForm({ questions }: { questions: TransferCandidate[] }) {
  const { lang, m } = useLanguageContext();
  const { state, setTransfers } = useWizardContext();
  const [picked, setPicked] = useState<Record<string, TransferAnswer>>({});
  const t = m.check;
  const current = (q: TransferCandidate): TransferAnswer =>
    state.answers.transfers?.[q.id] ?? picked[q.id] ?? 'same-coins';
  const unanswered = questions.filter((q) => state.answers.transfers?.[q.id] === undefined);

  return (
    <div className="country-form migration-form">
      <h3 className="country-form-title">{t.transfersTitle}</h3>
      <p>{t.transfersLead}</p>
      <ul className="country-list">
        {questions.map((q) => {
          const answered = state.answers.transfers?.[q.id] !== undefined;
          const coin = coinOf(q.coin.symbol);
          return (
            <li key={q.id} className="country-row">
              <fieldset className="migration-pair">
                <legend className="country-label">
                  {format(t.transferPair, {
                    outQuantity: formatQuantity(q.outQuantity, lang),
                    inQuantity: formatQuantity(q.inQuantity, lang),
                    coin,
                    from: sourceLabel(q.outSource, q.outTime, m),
                    to: sourceLabel(q.inSource, q.inTime, m),
                  })}
                </legend>
                {(['same-coins', 'separate'] as const).map((option) => (
                  <label key={option} className="migration-option">
                    <input
                      type="radio"
                      name={`transfer-${q.id}`}
                      checked={current(q) === option}
                      onChange={() => {
                        setPicked((p) => ({ ...p, [q.id]: option }));
                        if (answered) setTransfers({ [q.id]: option });
                      }}
                    />{' '}
                    {option === 'same-coins' ? t.transferSame : t.transferSeparate}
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
          onClick={() => setTransfers(Object.fromEntries(unanswered.map((q) => [q.id, current(q)])))}
        >
          {t.migrationConfirm}
        </button>
      ) : null}
    </div>
  );
}
