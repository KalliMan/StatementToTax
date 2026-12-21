import { useState } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { formatQuantity } from '../../lib/formatNumber';
import type { CryptoValueQuestion } from '../../pipeline';

const AMOUNT = /^\d+([.,]\d+)?$/;

/**
 * Asks the euro value the files do not give: a coin-to-coin trade without a fiat or stablecoin side
 * (OPEN QUESTION: crypto-trade-value), or the cost of coins received from outside the loaded files. Each answer is
 * saved when the field loses focus; every question stays on screen and can be changed.
 */
export function CryptoValueForm({ questions }: { questions: CryptoValueQuestion[] }) {
  const { lang, m } = useLanguageContext();
  const { state, setCryptoValue } = useWizardContext();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const t = m.check;
  const saved = (q: CryptoValueQuestion): string => state.answers.cryptoValues?.[q.id] ?? '';
  const shown = (q: CryptoValueQuestion): string =>
    drafts[q.id] ?? saved(q).replace('.', lang === 'bg' ? ',' : '.');
  const list = (items: CryptoValueQuestion['given']): string =>
    items.map((i) => `${formatQuantity(i.quantity, lang)} ${i.coin}`).join(' + ');

  const commit = (q: CryptoValueQuestion): void => {
    const text = (drafts[q.id] ?? '').trim();
    if (drafts[q.id] === undefined) return;
    if (text === '') setCryptoValue(q.id, null);
    else if (AMOUNT.test(text)) setCryptoValue(q.id, text.replace(',', '.'));
  };

  return (
    <div className="country-form crypto-value-form">
      <h3 className="country-form-title">{t.valuesTitle}</h3>
      <p>{t.valuesLead}</p>
      <ul className="country-list">
        {questions.map((q) => {
          const inputId = `crypto-value-${q.id}`;
          const draft = drafts[q.id];
          const invalid = draft !== undefined && draft.trim() !== '' && !AMOUNT.test(draft.trim());
          const rows = q.sources.map((s) => format(t.where, { file: s.file, row: String(s.row) })).join('; ');
          return (
            <li key={q.id} className="country-row">
              <label className="country-label" htmlFor={inputId}>
                {q.kind === 'trade'
                  ? format(t.valueTrade, { date: q.date, given: list(q.given), received: list(q.received) })
                  : format(t.valueDeposit, { date: q.date, received: list(q.received) })}
              </label>
              <input
                id={inputId}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="manual-input crypto-value-input"
                value={shown(q)}
                aria-invalid={invalid ? true : undefined}
                onChange={(event) => setDrafts((d) => ({ ...d, [q.id]: event.target.value }))}
                onBlur={() => commit(q)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commit(q);
                }}
              />
              <p className="country-suggestion">{invalid ? t.valueInvalid : rows}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
