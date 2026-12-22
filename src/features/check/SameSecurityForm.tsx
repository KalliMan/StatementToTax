import { useState } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import type { SecurityRef } from '../../pipeline';
import { securityLabel } from './securityLabel';

/**
 * For one company under two tickers, which no file shows: the user joins the two, and can undo it. Closed until
 * opened, because few users need it.
 */
export function SameSecurityForm({
  securities,
  joins,
}: {
  securities: SecurityRef[];
  joins: [SecurityRef, SecurityRef][];
}) {
  const { m } = useLanguageContext();
  const { joinSecurities, unjoinSecurities } = useWizardContext();
  const [picked, setPicked] = useState<[string, string]>(['', '']);
  const t = m.check;
  // A join or an answer can remove a security from the list.
  const chosen = picked.map((key) => (securities.some((s) => s.key === key) ? key : ''));
  const [first = '', second = ''] = chosen;
  const ready = first !== '' && second !== '' && first !== second;

  return (
    <details className="same-security">
      <summary>{t.joinSummary}</summary>
      <p>{t.joinText}</p>
      <div className="same-security-picks">
        {[t.joinFirst, t.joinSecond].map((label, index) => (
          <label key={label} className="same-security-pick">
            {label}
            <select
              className="same-security-select"
              value={chosen[index]}
              onChange={(event) => {
                const key = event.target.value;
                setPicked(index === 0 ? [key, second] : [first, key]);
              }}
            >
              <option value="">{t.joinChoose}</option>
              {securities.map((security) => (
                <option key={security.key} value={security.key}>
                  {securityLabel(security, m)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <button
        type="button"
        className="button button-secondary"
        disabled={!ready}
        onClick={() => {
          joinSecurities([first, second]);
          setPicked(['', '']);
        }}
      >
        {t.joinButton}
      </button>
      {joins.length > 0 ? (
        <>
          <h4 className="same-security-joined">{t.joinedTitle}</h4>
          <ul className="same-security-list">
            {joins.map(([a, b]) => (
              <li key={`${a.key}|${b.key}`}>
                <span>
                  {format(t.joinedPair, { first: securityLabel(a, m), second: securityLabel(b, m) })}
                </span>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => unjoinSecurities([a.key, b.key])}
                >
                  {t.joinRemove}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </details>
  );
}
