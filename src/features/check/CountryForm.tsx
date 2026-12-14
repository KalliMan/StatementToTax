import { CountryOptions } from '../../components/CountryOptions';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { countryName } from '../../lib/countries';
import type { MissingCountry } from '../../pipeline';

/**
 * One country select for every security whose country the files do not give. A suggestion is only shown; it is
 * set when the user clicks "accept", and only for rows that are still empty.
 */
export function CountryForm({ missing }: { missing: MissingCountry[] }) {
  const { lang, m } = useLanguageContext();
  const { state, setCountry } = useWizardContext();
  const answerOf = (item: MissingCountry): string => state.answers.countries[item.symbol.toUpperCase()] ?? '';
  const pending = missing.filter((item) => item.suggestion !== undefined && answerOf(item) === '');

  const acceptSuggestions = () => {
    for (const item of pending) {
      if (item.suggestion) setCountry(item.symbol, item.suggestion.country);
    }
  };

  return (
    <div className="country-form">
      <h3 className="country-form-title">{m.check.countriesTitle}</h3>
      <p>{m.check.countriesLead}</p>
      {pending.length > 0 ? (
        <button type="button" className="button button-secondary country-accept" onClick={acceptSuggestions}>
          {m.check.acceptSuggestions}
        </button>
      ) : null}
      <ul className="country-list">
        {missing.map((item) => {
          const selectId = `country-${item.symbol}`;
          const label = item.name ? `${item.symbol} · ${item.name}` : item.symbol;
          return (
            <li key={item.symbol} className="country-row">
              <label className="country-label" htmlFor={selectId}>
                {label}
              </label>
              <select
                id={selectId}
                className="country-select"
                value={answerOf(item)}
                onChange={(event) => setCountry(item.symbol, event.target.value)}
              >
                <CountryOptions />
              </select>
              {item.suggestion ? (
                <p className="country-suggestion">
                  {format(m.check.suggestion, {
                    country: countryName(item.suggestion.country, lang),
                    source: m.check.suggestionSources[item.suggestion.source],
                  })}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
