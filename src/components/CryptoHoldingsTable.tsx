import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { useYearOver } from '../contexts/wizard/useYearOver';
import { format } from '../i18n/format';
import { formatDate } from '../lib/formatDate';
import { formatAmount, formatPrecise, formatQuantity } from '../lib/formatNumber';
import { sofiaToday } from '../lib/taxYear';
import type { CryptoHoldingRow } from '../tax/bg/results';

/**
 * Crypto held on 31 December, for the user's records. It is not part of any appendix (open question
 * `crypto-holdings-declaration`), so nothing here is a field to copy. Renders nothing without crypto.
 */
export function CryptoHoldingsTable({ rows, year }: { rows: readonly CryptoHoldingRow[]; year: number }) {
  const { lang, m } = useLanguageContext();
  const over = useYearOver();
  if (rows.length === 0) return null;
  const t = m.results;
  const title = over
    ? format(t.cryptoHoldingsTitle, { year })
    : format(t.cryptoHoldingsTitleToDate, { date: formatDate(sofiaToday()) });
  return (
    <section className="holdings crypto-holdings" aria-labelledby="crypto-holdings-title">
      <h3 id="crypto-holdings-title" className="check-subtitle">
        {title}
      </h3>
      <p className="holdings-missing">{t.cryptoHoldingsNote}</p>
      <div className="holdings-table-wrap">
        <table className="holdings-table">
          <caption className="visually-hidden">{title}</caption>
          <thead>
            <tr>
              <th scope="col">{t.cryptoHoldingsColumns.coin}</th>
              <th scope="col">{t.cryptoHoldingsColumns.quantity}</th>
              <th scope="col">{t.cryptoHoldingsColumns.average}</th>
              <th scope="col">{t.cryptoHoldingsColumns.cost}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.instrumentKey}>
                <td>
                  <span className="holdings-symbol">{row.coin}</span>
                </td>
                <td className="holdings-number">{formatQuantity(row.quantity, lang)}</td>
                <td className="holdings-number">{formatPrecise(row.averageEur, lang, 8, 2)}</td>
                <td className="holdings-number">{formatAmount(row.costEur, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
