import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { formatDate } from '../../lib/formatDate';
import { formatAmount, formatQuantity } from '../../lib/formatNumber';
import type { OkCalcResult } from '../../lib/resultSections';

/**
 * The payouts the user marked as a trader's income (Appendix 2): a list for their accountant. A trader's income
 * follows the accounting rules, so there is deliberately no total and nothing to copy. Renders nothing without one.
 */
export function PayoutSummary({ result }: { result: OkCalcResult }) {
  const { lang, m } = useLanguageContext();
  if (result.businessPayouts.length === 0) return null;
  const t = m.results;

  return (
    <section className="payout-summary" aria-labelledby="payout-summary-title">
      <h3 id="payout-summary-title" className="check-subtitle">
        {t.businessTitle}
      </h3>
      <p>{t.businessLead}</p>
      <ul>
        {result.businessPayouts.map((payout) => (
          <li key={payout.eventId}>
            {format(t.businessLine, {
              date: formatDate(payout.date),
              tool: m.payoutTools[payout.tool],
              amount: formatQuantity(payout.gross.original.amount, lang),
              currency: payout.gross.original.currency,
              eur: formatAmount(payout.gross.eur, lang),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
