import { useMemo } from 'react';
import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { countryOptionGroups } from '../lib/countries';

/** The options of a country select: an empty choice, the common countries, then all of them by name. */
export function CountryOptions() {
  const { lang, m } = useLanguageContext();
  const groups = useMemo(() => countryOptionGroups(lang), [lang]);
  return (
    <>
      <option value="">{m.check.chooseCountry}</option>
      <optgroup label={m.countries.common}>
        {groups.common.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </optgroup>
      <optgroup label={m.countries.all}>
        {groups.all.map((country) => (
          <option key={country.code} value={country.code}>
            {country.name}
          </option>
        ))}
      </optgroup>
    </>
  );
}
