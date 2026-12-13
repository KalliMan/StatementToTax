import { useMemo } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { countriesSortedByName } from '../../lib/countries';
import type { MissingCountry } from '../../pipeline';

/** One country select for every security whose country the files do not give. */
export function CountryForm({ missing }: { missing: MissingCountry[] }) {
  const { lang, m } = useLanguageContext();
  const { state, setCountry } = useWizardContext();
  const countries = useMemo(() => countriesSortedByName(lang), [lang]);

  return (
    <div className="country-form">
      <h3 className="country-form-title">{m.check.countriesTitle}</h3>
      <p>{m.check.countriesLead}</p>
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
                value={state.answers.countries[item.symbol.toUpperCase()] ?? ''}
                onChange={(event) => setCountry(item.symbol, event.target.value)}
              >
                <option value="">{m.check.chooseCountry}</option>
                {countries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
