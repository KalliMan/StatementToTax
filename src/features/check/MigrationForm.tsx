import { useState } from 'react';
import type { MigrationCandidate } from '../../brokers/types';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { formatQuantity } from '../../lib/formatNumber';
import type { MigrationAnswer } from '../../pipeline';

const coinOf = (symbol: string): string => symbol.replace(/^CRYPTO:/, '');

/**
 * One question per pair that looks like a token rename (OPEN QUESTION: crypto-token-migration). "Rename" is
 * preselected. The calculation waits until the user confirms: choosing an option, or pressing the button for the
 * preselected ones, records the answer.
 */
export function MigrationForm({ questions }: { questions: MigrationCandidate[] }) {
  const { lang, m } = useLanguageContext();
  const { state, setMigrations } = useWizardContext();
  const [picked, setPicked] = useState<Record<string, MigrationAnswer>>({});
  const t = m.check;
  const current = (q: MigrationCandidate): MigrationAnswer =>
    state.answers.migrations?.[q.id] ?? picked[q.id] ?? 'rename';
  const unanswered = questions.filter((q) => state.answers.migrations?.[q.id] === undefined);

  const confirm = () => {
    setMigrations(Object.fromEntries(unanswered.map((q) => [q.id, current(q)])));
  };

  return (
    <div className="country-form migration-form">
      <h3 className="country-form-title">{t.migrationsTitle}</h3>
      <p>{t.migrationsLead}</p>
      <ul className="country-list">
        {questions.map((q) => {
          const answered = state.answers.migrations?.[q.id] !== undefined;
          const name = `migration-${q.id}`;
          return (
            <li key={q.id} className="country-row">
              <fieldset className="migration-pair">
                <legend className="country-label">
                  {format(t.migrationPair, {
                    date: q.time.slice(0, 10),
                    fromQuantity: formatQuantity(q.fromQuantity, lang),
                    from: coinOf(q.from.symbol),
                    toQuantity: formatQuantity(q.toQuantity, lang),
                    to: coinOf(q.to.symbol),
                  })}
                </legend>
                {(['rename', 'swap'] as const).map((option) => (
                  <label key={option} className="migration-option">
                    <input
                      type="radio"
                      name={name}
                      checked={current(q) === option}
                      onChange={() => {
                        setPicked((p) => ({ ...p, [q.id]: option }));
                        if (answered) setMigrations({ [q.id]: option });
                      }}
                    />{' '}
                    {option === 'rename'
                      ? t.migrationRename
                      : format(t.migrationSwap, { from: coinOf(q.from.symbol) })}
                  </label>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
      {unanswered.length > 0 ? (
        <button type="button" className="button button-primary" onClick={confirm}>
          {t.migrationConfirm}
        </button>
      ) : null}
    </div>
  );
}
