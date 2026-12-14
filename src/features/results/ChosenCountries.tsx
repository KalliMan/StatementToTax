import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { countryName } from '../../lib/countries';
import type { MissingCountry } from '../../pipeline';

/** The countries the user chose for securities the files did not name, with a way back to change them. */
export function ChosenCountries({ questions }: { questions: MissingCountry[] }) {
  const { lang, m } = useLanguageContext();
  const { state, goToStep } = useWizardContext();
  const chosen = questions.flatMap((question) => {
    const code = state.answers.countries[question.symbol.toUpperCase()];
    return code ? [{ symbol: question.symbol, name: countryName(code, lang) }] : [];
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
