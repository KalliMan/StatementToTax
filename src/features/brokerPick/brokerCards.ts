/**
 * The cards on the first step, in display order. Add a broker here when its reader is ready: the start-page
 * intro lists every available broker from this list, so its text needs no change.
 * Manual entry needs no file, so it has no download steps and is not a broker in the intro.
 */
export const brokerCards = [
  { id: 'revolut', available: true },
  { id: 'etrade', available: true },
  { id: 'trading212', available: true },
  { id: 'ibkr', available: true },
  { id: 'binance', available: true },
  { id: 'kucoin', available: true },
  { id: 'manual', available: true },
] as const;

export type BrokerCardId = (typeof brokerCards)[number]['id'];

/** Ids of the brokers whose files can be read today (manual entry excluded). */
export const availableBrokerIds = brokerCards
  .filter((card) => card.available && card.id !== 'manual')
  .map((card) => card.id);
