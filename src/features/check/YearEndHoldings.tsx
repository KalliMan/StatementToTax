import { useMemo } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { countryName } from '../../lib/countries';
import { formatQuantity } from '../../lib/formatNumber';
import type { HoldingRow } from '../../tax/bg/results';
import { holdingsAtYearEnd, yearsText } from './holdingsAtYearEnd';

/** The shares held on 31 December, as Appendix 8 Part I will list them, so that a missing purchase is noticed. */
export function YearEndHoldings({
  rows,
  year,
  chosenSymbols,
}: {
  rows: readonly HoldingRow[];
  year: number;
  /** Symbols whose country the user chose in the form above; the others come from the files. */
  chosenSymbols: ReadonlySet<string>;
}) {
  const { lang, m } = useLanguageContext();
  const { goToStep } = useWizardContext();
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
                  <td>
                    {countryName(holding.country, lang)}
                    <span className="holdings-country-source">
                      {' '}
                      {chosenSymbols.has(holding.symbol.toUpperCase()) ? t.countryChosen : t.countryFromFiles}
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
