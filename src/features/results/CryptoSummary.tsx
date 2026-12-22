import { CryptoHoldingsTable } from '../../components/CryptoHoldingsTable';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { formatAmount, formatQuantity } from '../../lib/formatNumber';
import { formatDate } from '../../lib/formatDate';
import type { OkCalcResult } from '../../lib/resultSections';

/**
 * What the crypto statement adds beyond Appendix 5, code 5082: the coins held on 31 December (for the user's
 * records), the coins sent to other wallets, the rewards, and a note on very frequent trading. Nothing here is a
 * field of the return. Renders nothing when the files have no crypto.
 */
export function CryptoSummary({ result }: { result: OkCalcResult }) {
  const { lang, m } = useLanguageContext();
  const { cryptoHoldings, cryptoTransfersOut, cryptoRewards } = result;
  const hasCrypto =
    cryptoHoldings.length > 0 ||
    cryptoTransfersOut.length > 0 ||
    cryptoRewards.length > 0 ||
    result.sales.some((sale) => sale.instrument.kind === 'crypto');
  if (!hasCrypto) return null;
  const t = m.results;

  return (
    <div className="crypto-summary">
      <CryptoHoldingsTable rows={cryptoHoldings} year={result.taxYear} />
      {cryptoTransfersOut.length > 0 ? (
        <section aria-labelledby="crypto-transfers-title">
          <h3 id="crypto-transfers-title" className="check-subtitle">
            {t.cryptoTransfersTitle}
          </h3>
          <p>{t.cryptoTransfersLead}</p>
          <ul>
            {cryptoTransfersOut.map((transfer) => (
              <li key={transfer.eventId}>
                {format(t.cryptoTransferLine, {
                  date: formatDate(transfer.date),
                  quantity: formatQuantity(transfer.quantity, lang),
                  coin: transfer.coin,
                  cost: formatAmount(transfer.costEur, lang),
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {cryptoRewards.length > 0 ? (
        <section aria-labelledby="crypto-rewards-title">
          <h3 id="crypto-rewards-title" className="check-subtitle">
            {t.cryptoRewardsTitle}
          </h3>
          <p>{t.cryptoRewardsLead}</p>
          <ul>
            {cryptoRewards.map((reward) => (
              <li key={reward.eventId}>
                {format(t.cryptoRewardLine, {
                  date: formatDate(reward.date),
                  quantity: formatQuantity(reward.quantity, lang),
                  coin: reward.coin,
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="disclaimer">{t.cryptoBusinessNote}</p>
    </div>
  );
}
