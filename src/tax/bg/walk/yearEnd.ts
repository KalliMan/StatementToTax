import { Dec, dec, fmt2, round2 } from '../../../core/decimal';
import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument } from '../../../core/events';
import type { CryptoHoldingRow, DividendRow, HoldingRow, InterestCreditRow, InterestItem } from '../results';
import { supportedTaxYears } from '../rules';
import { compareStrings, instrumentLabel, isCrypto, issue } from './common';
import type { Walk } from './context';

/** The rows that come from the whole year: holdings on 31 December, dividends per payer, credits per country. */
export function yearEndRows(walk: Walk): {
  holdings: HoldingRow[];
  cryptoHoldings: CryptoHoldingRow[];
  dividends: DividendRow[];
  interestCredits: InterestCreditRow[];
} {
  // Appendix 8 Part I: holdings on 31 December, one row per instrument.
  const missingCountry = new Map<
    string,
    { instrument: Instrument; source: BrokerEvent['source'] | undefined }
  >();
  const requireCountry = (instrument: Instrument, source: BrokerEvent['source'] | undefined): string => {
    if (!instrument.country) {
      const key = instrumentKey(instrument);
      if (!missingCountry.has(key)) missingCountry.set(key, { instrument, source });
      return '';
    }
    return instrument.country;
  };
  const holdingRows: HoldingRow[] = [];
  const cryptoHoldingRows: CryptoHoldingRow[] = [];
  for (const [key, h] of walk.holdings) {
    if (h.quantity.lessThanOrEqualTo(0)) continue;
    const instrument = walk.instruments.get(key) as Instrument;
    if (instrument.kind === 'fund') continue;
    if (isCrypto(instrument)) {
      // OPEN QUESTION: crypto-holdings-declaration (information only, not in Appendix 8)
      walk.markLots(h.lots);
      for (const lot of h.lots) walk.markUse('crypto-holdings-declaration', lot.eventId);
      cryptoHoldingRows.push({
        instrumentKey: key,
        coin: instrumentLabel(instrument),
        quantity: h.quantity.toFixed(),
        costEur: fmt2(h.costEur),
        averageEur: h.costEur.div(h.quantity).toDecimalPlaces(8).toFixed(),
        lots: h.lots.map((lot) => ({
          eventId: lot.eventId,
          source: lot.source,
          date: lot.date,
          quantity: lot.quantity,
          costOriginal: lot.costOriginal,
          conversions: lot.conversions,
          ...(lot.feeCoin ? { feeCoin: lot.feeCoin } : {}),
        })),
      });
      continue;
    }
    const country = requireCountry(instrument, h.lots[0]?.source);
    walk.markLots(h.lots);
    // OPEN QUESTION: app8-part1-grouping
    if (h.lots.length > 1) for (const lot of h.lots) walk.markUse('app8-part1-grouping', lot.eventId);
    // OPEN QUESTION: etf-in-appendix8
    if (instrument.kind === 'etf') for (const lot of h.lots) walk.markUse('etf-in-appendix8', lot.eventId);
    // OPEN QUESTION: fee-other-currency
    for (const lot of h.lots) if (lot.convertedFee) walk.markUse('fee-other-currency', lot.eventId);
    // OPEN QUESTION: mixed-currency-cost
    for (const lot of h.lots) if (lot.convertedCost) walk.markUse('mixed-currency-cost', lot.eventId);
    holdingRows.push({
      instrumentKey: key,
      instrument,
      country,
      quantity: h.quantity.toFixed(),
      acquisitionDate: h.openedOn,
      costOriginal: { amount: fmt2(h.costOriginal), currency: h.currency },
      costEur: fmt2(h.costEur),
      lots: h.lots.map((lot) => ({
        eventId: lot.eventId,
        source: lot.source,
        date: lot.date,
        quantity: lot.quantity,
        costOriginal: lot.costOriginal,
        conversions: lot.conversions,
        ...(lot.convertedFee ? { convertedFee: lot.convertedFee } : {}),
        ...(lot.convertedCost ? { convertedCost: lot.convertedCost } : {}),
      })),
    });
  }
  holdingRows.sort((a, b) => compareStrings(a.instrument.symbol, b.instrument.symbol));
  cryptoHoldingRows.sort((a, b) => compareStrings(a.coin, b.coin));

  // Appendix 8 Part III: dividends, one row per payer.
  const dividendRows: DividendRow[] = [];
  for (const [key, items] of walk.dividendGroups) {
    const instrument = walk.instruments.get(key) as Instrument;
    const country = requireCountry(instrument, items[0]?.source);
    const gross = round2(items.reduce((sum, item) => sum.plus(dec(item.gross.eur)), new Dec(0)));
    const foreignTax = round2(items.reduce((sum, item) => sum.plus(dec(item.tax.eur)), new Dec(0)));
    const bgTax = round2(gross.times(supportedTaxYears[walk.taxYear]?.dividendTaxRate ?? '0'));
    const allowedCredit = Dec.min(foreignTax, bgTax);
    dividendRows.push({
      instrumentKey: key,
      instrument,
      country,
      incomeCode: '8141',
      methodCode: '1',
      gross: fmt2(gross),
      foreignTax: fmt2(foreignTax),
      bgTax: fmt2(bgTax),
      allowedCredit: fmt2(allowedCredit),
      taxDue: fmt2(bgTax.minus(allowedCredit)),
      items,
    });
  }
  dividendRows.sort((a, b) => compareStrings(a.instrument.symbol, b.instrument.symbol));

  // Appendix 9 Part II: interest with foreign tax withheld, one row per payer country.
  const creditGroups = new Map<string, InterestItem[]>();
  for (const item of walk.interestItems) {
    if (!item.tax) continue;
    const country = requireCountry(item.payer, item.source);
    const items = creditGroups.get(country) ?? [];
    items.push(item);
    creditGroups.set(country, items);
  }
  const interestCredits: InterestCreditRow[] = [];
  for (const [country, items] of creditGroups) {
    const gross = round2(items.reduce((sum, item) => sum.plus(dec(item.gross.eur)), new Dec(0)));
    const foreignTax = round2(items.reduce((sum, item) => sum.plus(dec(item.tax?.eur ?? '0')), new Dec(0)));
    // OPEN QUESTION: interest-credit-cap
    const bgTax = round2(gross.times(supportedTaxYears[walk.taxYear]?.interestTaxRate ?? '0'));
    const allowedCredit = Dec.min(foreignTax, bgTax);
    interestCredits.push({
      country,
      incomeCode: '603',
      methodCode: '1', // CHECK WITH NAP PORTAL (Jan 2027)
      gross: fmt2(gross),
      foreignTax: fmt2(foreignTax),
      bgTax: fmt2(bgTax),
      allowedCredit: fmt2(allowedCredit),
      items,
    });
    for (const item of items) walk.markUse('interest-credit-cap', item.eventId);
  }
  interestCredits.sort((a, b) => compareStrings(a.country, b.country));

  for (const { instrument, source } of missingCountry.values()) {
    walk.issues.push(
      issue('blocking', 'missing-country', { instrument: instrumentLabel(instrument) }, source),
    );
  }

  return {
    holdings: holdingRows,
    cryptoHoldings: cryptoHoldingRows,
    dividends: dividendRows,
    interestCredits,
  };
}
