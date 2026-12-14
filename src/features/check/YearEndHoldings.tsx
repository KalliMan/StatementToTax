import { useMemo } from 'react';
import { CountryPicker } from '../../components/CountryPicker';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { formatQuantity } from '../../lib/formatNumber';
import type { HoldingRow } from '../../tax/bg/results';
import { holdingsAtYearEnd, yearsText } from './holdingsAtYearEnd';

const COUNTRY_CODE = /^[A-Z]{2}$/;

/** The shares held on 31 December, as Appendix 8 Part I will list them, so that a missing purchase is noticed. */
export function YearEndHoldings({ rows, year }: { rows: readonly HoldingRow[]; year: number }) {
  const { lang, m } = useLanguageContext();
  const { state, goToStep, setCountry } = useWizardContext();
  const holdings = useMemo(() => holdingsAtYearEnd(rows), [rows]);
  const t = m.check;

  return (
    <section className="holdings" aria-labelledby="holdings-title">
      <h3 id="holdings-title" className="check-subtitle">
        {format(t.holdingsTitle, { year })}
      </h3>
      {holdings.length === 0 ? (
        <p className="holdings-empty">{format(t.noHoldings, { year })}</p>
      ) : (
        <div className="holdings-table-wrap">
          <table className="holdings-table">
            <caption className="visually-hidden">{format(t.holdingsTitle, { year })}</caption>
            <thead>
              <tr>
                <th scope="col">{t.holdingsColumns.instrument}</th>
                <th scope="col">{t.holdingsColumns.quantity}</th>
                <th scope="col">{t.holdingsColumns.years}</th>
                <th scope="col">{t.holdingsColumns.country}</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((holding) => (
                <tr key={holding.key}>
                  <td>
                    <span className="holdings-symbol">{holding.symbol}</span>
                    {holding.name ? <span className="holdings-name"> {holding.name}</span> : null}
                  </td>
                  <td className="holdings-number">{formatQuantity(holding.quantity, lang)}</td>
                  <td>{yearsText(holding)}</td>
                  <td className="holdings-country">
                    <CountryPicker
                      id={`holdings-country-${holding.key.replace(/[^A-Za-z0-9_-]/g, '_')}`}
                      value={holding.country}
                      ariaLabel={`${t.holdingsColumns.country}: ${holding.symbol}`}
                      onChange={(code) => setCountry(holding.symbol, code)}
                    />
                    <span className="holdings-country-source">
                      {COUNTRY_CODE.test(state.answers.countries[holding.symbol.toUpperCase()] ?? '')
                        ? t.countryChosen
                        : t.countryFromFiles}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="holdings-missing">{t.holdingsMissing}</p>
      <button type="button" className="button button-secondary" onClick={() => goToStep(2)}>
        {t.addMissing}
      </button>
    </section>
  );
}
