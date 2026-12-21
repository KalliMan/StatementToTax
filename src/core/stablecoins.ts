/**
 * Stablecoins and the fiat currency each one is pegged to. Readers use the list only to pick the counter side of a
 * coin-to-coin trade; whether 1 coin counts as 1 unit of the currency is a tax decision made in
 * `src/tax/bg/valueCrypto.ts` (OPEN QUESTION: crypto-stablecoin-par).
 */
export const STABLECOIN_PEGS: Readonly<Record<string, string>> = {
  USDT: 'USD',
  USDC: 'USD',
  FDUSD: 'USD',
  EURC: 'EUR',
  EURI: 'EUR',
};

export function stablecoinPeg(coin: string): string | undefined {
  return STABLECOIN_PEGS[coin.toUpperCase()];
}
