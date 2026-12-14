export interface AppConfig {
  /** Maximum number of brokers (manual entry excluded) a user may load. null = no limit (current setting). */
  freeTierBrokerLimit: number | null;
  /** The tax year the app calculates. The return for it is filed in the following year. */
  taxYear: number;
}

export const config: AppConfig = {
  freeTierBrokerLimit: null,
  taxYear: 2026,
};
