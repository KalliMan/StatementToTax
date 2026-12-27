import { dec } from '../../core/decimal';
import type { BrokerEvent, Instrument } from '../../core/events';
import { cryptoInstrument } from '../shared/crypto';
import type { ManualEntry, ManualPayout } from './types';

export const MANUAL_BROKER = 'manual';
/** Who pays in a payout entry. Only Meta for now. */
const PAYER = 'Meta';

/** A payout has no security: an event with a payer as instrument would mix with shares of the same ticker. */
type SecurityEntry = Exclude<ManualEntry, ManualPayout>;

function instrumentOf(entry: SecurityEntry): Instrument {
  // A split has no ISIN, country or kind: it joins the holding with the key SYMBOL:<LABEL>.
  if (entry.kind === 'split') return { symbol: entry.label.toUpperCase() };
  // A coin joins the holding of the same coin from every exchange file.
  if (entry.instrumentKind === 'crypto') return cryptoInstrument(entry.label);
  return {
    symbol: entry.label.toUpperCase(),
    ...(entry.name !== undefined ? { name: entry.name } : {}),
    ...(entry.isin !== undefined ? { isin: entry.isin } : {}),
    country: entry.country,
    kind: entry.instrumentKind,
  };
}

function eventOf(entry: ManualEntry, index: number): BrokerEvent {
  const common = {
    id: `manual:${entry.id}`,
    source: { broker: MANUAL_BROKER, file: '', row: index + 1 },
    time: entry.date,
  };
  if (entry.kind === 'payout') {
    return {
      ...common,
      type: 'PAYOUT',
      gross: { amount: entry.amount, currency: entry.currency },
      payout: { payer: PAYER, tool: entry.tool },
    };
  }
  const base = { ...common, instrument: instrumentOf(entry) };
  switch (entry.kind) {
    case 'split':
      return { ...base, type: 'SPLIT', splitRatio: { from: entry.from, to: entry.to } };
    case 'lot':
      return {
        ...base,
        type: 'BUY',
        quantity: entry.quantity,
        gross: { amount: entry.totalCost, currency: entry.currency },
      };
    case 'sale':
      return {
        ...base,
        type: 'SELL',
        quantity: entry.quantity,
        gross: { amount: entry.proceeds, currency: entry.currency },
      };
    case 'dividend':
      return {
        ...base,
        type: 'DIVIDEND',
        gross: { amount: entry.gross, currency: entry.currency },
        taxWithheld: { amount: entry.taxWithheld, currency: entry.currency },
        net: { amount: dec(entry.gross).minus(dec(entry.taxWithheld)).toFixed(), currency: entry.currency },
      };
  }
}

/** The entries as broker-neutral events (the source row is the 1-based position in the list) and their instruments. */
export function manualToEvents(entries: ManualEntry[]): { events: BrokerEvent[]; instruments: Instrument[] } {
  return {
    events: entries.map(eventOf),
    // A split gives the readers' information (country, name, ISIN) about nothing.
    instruments: entries.flatMap((entry) =>
      entry.kind === 'payout' || entry.kind === 'split' || entry.instrumentKind === 'crypto'
        ? []
        : [instrumentOf(entry)],
    ),
  };
}
