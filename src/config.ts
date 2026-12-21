export interface AppConfig {
  /** Maximum number of brokers (manual entry excluded) a user may load. null = no limit (current setting). */
  freeTierBrokerLimit: number | null;
  /** The tax year the app calculates. The return for it is filed in the following year. */
  taxYear: number;
  /**
   * Brokers whose reader was built from public format descriptions and invented files only, not yet checked on a
   * real export. They carry a "Демо" badge on the start page and a notice on the Files page. Remove an id once its
   * reader has been checked against real files.
   */
  demoBrokers: readonly string[];
}

export const config: AppConfig = {
  freeTierBrokerLimit: null,
  taxYear: 2026,
  demoBrokers: ['trading212', 'ibkr', 'binance', 'kucoin'],
};
