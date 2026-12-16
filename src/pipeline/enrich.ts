import { sofiaDate, yearOf } from '../core/dates';
import { Dec, dec } from '../core/decimal';
import { instrumentKey } from '../core/events';
import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import { suggestCountry, type IssuerTable } from '../reference/issuerCountries';
import type { MissingCountry, UserAnswers } from './types';

const COUNTRY = /^[A-Z]{2}$/;

function isDecimal(s: string | undefined): s is string {
  return s !== undefined && /^-?\d+(\.\d+)?$/.test(s);
}

/**
 * Adds ISIN, name and country that a reader learned from its files to the events of the same symbol, then the
 * user's country answers. A valid answer is an explicit, visible choice of the user (in the holdings table or the
 * country form) and so overrides a country from a file; clearing it goes back to the file's country. The
 * `country-conflict` check below is only about files disagreeing with each other; an answer is not part of it.
 */
export function enrich(
  events: BrokerEvent[],
  instruments: Instrument[],
  answers: UserAnswers,
): { events: BrokerEvent[]; issues: Issue[] } {
  const issues: Issue[] = [];

  // Upper-case symbol -> what the files say about it.
  const known = new Map<string, { isins: string[]; info: Instrument }>();
  // Upper-case symbol -> every country a file or a manual entry gives for it. Two different ones stop the run.
  const countries = new Map<string, string[]>();
  for (const instrument of instruments) {
    const symbol = instrument.symbol.toUpperCase();
    const entry = known.get(symbol) ?? { isins: [], info: { symbol: instrument.symbol } };
    known.set(symbol, entry);
    if (instrument.isin !== undefined && !entry.isins.includes(instrument.isin)) {
      entry.isins.push(instrument.isin);
      entry.info.isin ??= instrument.isin;
    }
    entry.info.name ??= instrument.name;
    entry.info.country ??= instrument.country;
    if (instrument.country !== undefined) {
      const list = countries.get(symbol) ?? [];
      if (!list.includes(instrument.country)) list.push(instrument.country);
      countries.set(symbol, list);
    }
  }
  for (const [symbol, list] of countries) {
    if (list.length > 1) {
      issues.push({
        severity: 'blocking',
        code: 'country-conflict',
        params: { symbol, countries: list.join(', ') },
      });
    }
  }
  for (const [symbol, entry] of known) {
    if (entry.isins.length > 1) {
      issues.push({
        severity: 'blocking',
        code: 'instrument-conflict',
        params: { symbol, isins: entry.isins.join(', ') },
      });
    }
  }

  const validAnswers = new Map<string, string>();
  for (const [symbol, country] of Object.entries(answers.countries)) {
    if (COUNTRY.test(country)) validAnswers.set(symbol.toUpperCase(), country);
  }

  const enriched = events.map((event) => {
    if (!event.instrument) return event;
    const symbol = event.instrument.symbol.toUpperCase();
    const info = known.get(symbol)?.info;
    const instrument: Instrument = { ...event.instrument };
    if (instrument.isin === undefined && info) {
      if (info.isin !== undefined) instrument.isin = info.isin;
      if (instrument.name === undefined && info.name !== undefined) instrument.name = info.name;
      if (instrument.country === undefined && info.country !== undefined) instrument.country = info.country;
    }
    const answer = validAnswers.get(symbol);
    if (answer !== undefined) instrument.country = answer;
    return { ...event, instrument };
  });
  return { events: enriched, issues };
}

function compareEvents(
  a: { date: string; event: BrokerEvent },
  b: { date: string; event: BrokerEvent },
): number {
  // A split takes effect at the start of its day: before every other event of the same Sofia date (as in the engine).
  const splitFirst = (x: BrokerEvent): string => (x.type === 'SPLIT' ? '0' : '1');
  const keys: [string, string][] = [
    [a.date, b.date],
    [splitFirst(a.event), splitFirst(b.event)],
    [a.event.time, b.event.time],
    [a.event.source.broker, b.event.source.broker],
    [a.event.source.file, b.event.source.file],
  ];
  for (const [x, y] of keys) if (x !== y) return x < y ? -1 : 1;
  return a.event.source.row - b.event.source.row;
}

/**
 * Instruments without a country that the engine will need it for: a non-zero quantity at 31 December of the tax
 * year, a dividend in the tax year, or interest in the tax year with foreign tax withheld. Each one gets a suggested country when the SEC table (if given) or the ISIN
 * prefix offers one; the user still has to accept it.
 */
export function instrumentsNeedingCountry(
  events: BrokerEvent[],
  taxYear: number,
  issuerTable?: IssuerTable,
): MissingCountry[] {
  const dated: { date: string; event: BrokerEvent }[] = [];
  for (const event of events) {
    try {
      dated.push({ date: sofiaDate(event.time), event });
    } catch {
      // The engine reports an invalid time; it has nothing to do with the country.
    }
  }
  dated.sort(compareEvents);

  const lastDay = `${taxYear}-12-31`;
  const quantities = new Map<string, Dec>();
  const instruments = new Map<string, Instrument>(); // merged details per instrument
  const needed = new Set<string>();
  for (const { date, event } of dated) {
    const instrument = event.instrument;
    if (!instrument || date > lastDay) continue;
    const key = instrumentKey(instrument);
    const merged = instruments.get(key) ?? { symbol: instrument.symbol };
    instruments.set(key, {
      ...merged,
      isin: merged.isin ?? instrument.isin,
      name: merged.name ?? instrument.name,
      country: merged.country ?? instrument.country,
      kind: merged.kind ?? instrument.kind,
    });
    const quantity = quantities.get(key) ?? new Dec(0);
    if (event.type === 'BUY' || event.type === 'VEST' || event.type === 'ESPP_PURCHASE') {
      if (isDecimal(event.quantity)) quantities.set(key, quantity.plus(dec(event.quantity)));
    } else if (event.type === 'SELL') {
      if (isDecimal(event.quantity)) quantities.set(key, quantity.minus(dec(event.quantity)));
    } else if (event.type === 'SPLIT') {
      const ratio = event.splitRatio;
      if (ratio !== undefined) {
        if (isDecimal(ratio.from) && isDecimal(ratio.to) && dec(ratio.from).greaterThan(0)) {
          quantities.set(key, quantity.times(dec(ratio.to)).div(dec(ratio.from)));
        }
      } else if (isDecimal(event.quantityAfter)) quantities.set(key, dec(event.quantityAfter));
    } else if (event.type === 'DIVIDEND' && yearOf(date) === taxYear) {
      needed.add(key);
    } else if (
      // Interest needs the payer's country only when foreign tax was withheld (Appendix 9 is per country).
      event.type === 'INTEREST' &&
      yearOf(date) === taxYear &&
      event.taxWithheld !== undefined &&
      isDecimal(event.taxWithheld.amount) &&
      dec(event.taxWithheld.amount).greaterThan(0)
    ) {
      needed.add(key);
    }
  }
  for (const [key, quantity] of quantities) {
    if (!quantity.isZero()) needed.add(key);
  }

  const missing: MissingCountry[] = [];
  for (const key of needed) {
    const instrument = instruments.get(key);
    // Crypto has no issuer and no country: Appendix 5 and the crypto table do not need one.
    if (!instrument || instrument.country !== undefined || instrument.kind === 'crypto') continue;
    const entry: MissingCountry = { symbol: instrument.symbol };
    if (instrument.isin !== undefined) entry.isin = instrument.isin;
    if (instrument.name !== undefined) entry.name = instrument.name;
    const suggestion = suggestCountry(instrument, issuerTable);
    if (suggestion !== undefined) entry.suggestion = suggestion;
    missing.push(entry);
  }
  return missing.sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
}
