import { CryptoHoldingsTable } from '../../components/CryptoHoldingsTable';
import type { CryptoHoldingRow } from '../../tax/bg/results';

/** In the check step the table helps the user notice a missing purchase, as the share holdings do. */
export function CryptoHoldings({ rows, year }: { rows: readonly CryptoHoldingRow[]; year: number }) {
  return <CryptoHoldingsTable rows={rows} year={year} />;
}
