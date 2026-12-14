import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { countryName } from '../../lib/countries';
import type { MissingCountry } from '../../pipeline';
import type { HoldingRow } from '../../tax/bg/results';
import { holdingsAtYearEnd } from '../check/holdingsAtYearEnd';

const COUNTRY_CODE = /^[A-Z]{2}$/;

/**
 * The countries the user chose, with a way back to change them: for securities the files did not name, and for
 * shares whose country from the files the user changed in the holdings table. Only securities that are in this
 * result are listed.
 */
export function ChosenCountries({
  questions,
  rows,
}: {
  questions: MissingCountry[];
  rows: readonly HoldingRow[];
}) {
  const { lang, m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();
  const symbols = new Map<string, string>(); // upper-case symbol -> symbol as shown
  for (const question of questions) symbols.set(question.symbol.toUpperCase(), question.symbol);
  for (const holding of holdingsAtYearEnd(rows)) {
    const upper = holding.symbol.toUpperCase();
    if (!symbols.has(upper)) symbols.set(upper, holding.symbol);
  }
  const chosen = [...symbols]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .flatMap(([upper, symbol]) => {
      const code = state.answers.countries[upper];
      return code !== undefined && COUNTRY_CODE.test(code) ? [{ symbol, name: countryName(code, lang) }] : [];
    });
  if (chosen.length === 0) return null;

  return (
    <div className="chosen-countries" role="note">
      <div className="chosen-countries-main">
        <p className="chosen-countries-title">{m.results.countriesChosen}</p>
        <ul className="chosen-countries-list">
          {chosen.map((item) => (
            <li key={item.symbol}>
              {item.symbol} · {item.name}
            </li>
          ))}
        </ul>
      </div>
      <button type="button" className="button button-secondary" onClick={() => goToStep(3)}>
        {m.results.changeCountries}
      </button>
    </div>
  );
}
