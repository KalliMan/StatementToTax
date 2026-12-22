import { sofiaDate, yearOf } from '../../core/dates';
import { Dec, dec, fmt2, round2 } from '../../core/decimal';
import { instrumentKey } from '../../core/events';
import { assumedOrderSales, sortEvents } from '../../core/order';
import type { DatedEvent } from '../../core/order';
import { planSplits, splitRatioOf } from '../../core/splits';
import type { BrokerEvent, Instrument, InterestKind, Money } from '../../core/events';
import type { Issue, IssueCode } from '../../core/issues';
import type { RateTable } from '../../rates/RateTable';
import type { RateNeed } from '../../rates/loadRates';
import { toCurrency, toEur } from './conversion';
import type { Conversion } from './conversion';
import { addPurchase, applySplit, emptyHolding, removeQuantityKeepCost, removeShares } from './holdings';
import type { HoldingState, LotRecord } from './holdings';
import { openQuestions } from './openQuestions';
import type { LevaCostRounding, OpenQuestionId } from './openQuestions';
import { defaultCalcOptions } from './results';
import type {
  Appendix5Table2,
  Appendix6Interest,
  CalcOptions,
  CalcResult,
  CryptoHoldingRow,
  CryptoReward,
  CryptoTransferOut,
  DividendItem,
  DividendRow,
  FeeCoinDetail,
  FieldValue,
  HoldingRow,
  InterestCreditRow,
  InterestItem,
  LevaRoundingImpact,
  OpenQuestionUse,
  SaleDetail,
} from './results';
import { EURO_START, supportedTaxYears } from './rules';

export interface CalcInput {
  events: BrokerEvent[];
  taxYear: number;
  rates: RateTable;
  options?: CalcOptions;
}

const ALL_POLICIES: LevaCostRounding[] = ['bgn-per-lot', 'eur-per-lot', 'none'];
const UNSUPPORTED_TYPES = new Set(['CORPORATE_ACTION', 'TRANSFER_IN', 'TAX_ADJUSTMENT']);

function issue(
  severity: Issue['severity'],
  code: IssueCode,
  params: Record<string, string>,
  source?: BrokerEvent['source'],
): Issue {
  return source ? { severity, code, source, params } : { severity, code, params };
}

const isCrypto = (i: Instrument | undefined): boolean => i?.kind === 'crypto';

function instrumentLabel(i: Instrument): string {
  if (isCrypto(i)) return i.name ?? i.symbol;
  return i.isin ? `${i.symbol} (${i.isin})` : i.symbol;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isDecimalString(s: string | undefined): s is string {
  return s !== undefined && /^-?\d+(\.\d+)?$/.test(s);
}

function isPositive(s: string | undefined): boolean {
  return isDecimalString(s) && dec(s).greaterThan(0);
}

function isValidMoney(m: Money | undefined): m is Money {
  return m !== undefined && isDecimalString(m.amount) && m.currency.trim() !== '';
}

function isNonZero(m: Money | undefined): m is Money {
  return m !== undefined && !dec(m.amount).isZero();
}

/** Step 2 and 3: Sofia dates, stable ordering, validation. Returns only the events that passed validation. */
function prepare(events: BrokerEvent[], taxYear: number): { events: DatedEvent[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const dated: DatedEvent[] = [];
  for (const event of events) {
    let date: string;
    try {
      date = sofiaDate(event.time);
    } catch {
      issues.push(issue('blocking', 'missing-field', { field: 'time' }, event.source));
      continue;
    }
    dated.push({ event, date });
  }
  const valid: DatedEvent[] = [];
  const lastDay = `${taxYear}-12-31`;
  const firstDay = `${taxYear}-01-01`;
  for (const p of sortEvents(dated)) {
    const { event, date } = p;
    if (date > lastDay) {
      issues.push(issue('warning', 'event-after-tax-year', { date }, event.source));
      continue;
    }
    const before = issues.length;
    if (event.needsReview !== undefined) {
      issues.push(issue('blocking', 'event-needs-review', { reason: event.needsReview }, event.source));
    }
    // A transfer out of a crypto holding only reduces it (`crypto-transfer-out`); for anything else it is not understood.
    const unsupportedTransferOut = event.type === 'TRANSFER_OUT' && !isCrypto(event.instrument);
    const cryptoTransferIn = event.type === 'TRANSFER_IN' && isCrypto(event.instrument);
    if (cryptoTransferIn) {
      // Coins from outside the loaded files: their cost is unknown and never taken as 0. The pipeline pairs them with a
      // withdrawal or asks the user for the cost before the engine runs.
      issues.push(
        issue(
          'blocking',
          'crypto-transfer-in',
          {
            coin: instrumentLabel(event.instrument as Instrument),
            date,
            quantity: event.quantity ?? '',
          },
          event.source,
        ),
      );
    } else if (UNSUPPORTED_TYPES.has(event.type) || unsupportedTransferOut) {
      issues.push(issue('blocking', 'unsupported-event-type', { type: event.type }, event.source));
    }
    // A number of coins as a price must be valued in fiat before the engine (valueCrypto.ts); never guessed here.
    const unvalued = [event.gross, event.price, event.fees].find((m) => m?.asset === 'crypto');
    if (unvalued) {
      issues.push(
        issue(
          'blocking',
          'crypto-not-valued',
          { coin: unvalued.currency, quantity: unvalued.amount, date },
          event.source,
        ),
      );
    }
    for (const field of missingFields(event, date >= firstDay)) {
      issues.push(issue('blocking', 'missing-field', { field }, event.source));
    }
    if (issues.length === before) valid.push(p);
  }
  return { events: valid, issues };
}

/**
 * Fields that are required for the event type but absent or malformed. A sale before the tax year only reduces the
 * holding (its quantity is all the engine uses), so it needs no price.
 */
function missingFields(e: BrokerEvent, inTaxYear: boolean): string[] {
  const missing: string[] = [];
  const needInstrument = (): void => {
    if (!e.instrument || e.instrument.symbol.trim() === '') missing.push('instrument');
  };
  const optionalMoney = (field: 'gross' | 'price' | 'fees' | 'taxWithheld' | 'fmv'): void => {
    if (e[field] !== undefined && !isValidMoney(e[field])) missing.push(field);
  };
  switch (e.type) {
    case 'BUY':
    case 'SELL':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.gross === undefined && e.price === undefined && (e.type === 'BUY' || inTaxYear)) {
        missing.push('price');
      }
      optionalMoney('gross');
      optionalMoney('price');
      optionalMoney('fees');
      if (e.feeCoin !== undefined) {
        const valid =
          isPositive(e.feeCoin.quantity) &&
          isCrypto(e.feeCoin.instrument) &&
          isCrypto(e.instrument) &&
          e.feeCoin.instrument.symbol !== e.instrument?.symbol;
        if (!valid) missing.push('feeCoin');
      }
      break;
    case 'DIVIDEND':
      needInstrument();
      if (e.gross === undefined) missing.push('gross');
      if (e.taxWithheld === undefined) missing.push('taxWithheld');
      optionalMoney('gross');
      optionalMoney('taxWithheld');
      break;
    case 'INTEREST':
      // Interest before the tax year is ignored by the engine, so it is not checked.
      if (!inTaxYear) break;
      needInstrument();
      if (!isValidMoney(e.gross) || !dec(e.gross.amount).greaterThan(0)) missing.push('gross');
      if (e.taxWithheld !== undefined) {
        const taxOk =
          isValidMoney(e.taxWithheld) &&
          !dec(e.taxWithheld.amount).isNegative() &&
          isValidMoney(e.gross) &&
          e.taxWithheld.currency === e.gross.currency;
        if (!taxOk) missing.push('taxWithheld');
      }
      if (e.interestKind !== 'broker-cash' && e.interestKind !== 'securities-lending')
        missing.push('interestKind');
      break;
    case 'VEST':
    case 'ESPP_PURCHASE':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.fmv === undefined) missing.push('fmv');
      optionalMoney('fmv');
      break;
    case 'REWARD':
    case 'TRANSFER_OUT':
    case 'NETWORK_FEE':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (e.type === 'NETWORK_FEE' && !isCrypto(e.instrument)) missing.push('instrument');
      break;
    case 'TOKEN_MIGRATION':
      needInstrument();
      if (!isPositive(e.quantity)) missing.push('quantity');
      if (!e.migrateTo || !isPositive(e.migrateTo.quantity) || e.migrateTo.instrument.symbol.trim() === '')
        missing.push('migrateTo');
      break;
    case 'SPLIT':
      needInstrument();
      if (e.splitRatio !== undefined) {
        if (!isPositive(e.splitRatio.from) || !isPositive(e.splitRatio.to)) missing.push('splitRatio');
      } else {
        if (!isPositive(e.quantityBefore)) missing.push('quantityBefore');
        if (!isPositive(e.quantityAfter)) missing.push('quantityAfter');
      }
      break;
    default:
      break;
  }
  return missing;
}

interface WalkOutput {
  issues: Issue[];
  sales: SaleDetail[];
  holdings: HoldingRow[];
  cryptoHoldings: CryptoHoldingRow[];
  cryptoTransfersOut: CryptoTransferOut[];
  cryptoRewards: CryptoReward[];
  dividends: DividendRow[];
  interest: InterestItem[];
  interestCredits: InterestCreditRow[];
  uses: Map<OpenQuestionId, Set<string>>;
}

// OPEN QUESTION: employee-share-cost
function grossOf(e: BrokerEvent): Money {
  if (e.type === 'VEST' || e.type === 'ESPP_PURCHASE') {
    const fmv = e.fmv as Money;
    return {
      amount: dec(fmv.amount)
        .times(dec(e.quantity as string))
        .toFixed(),
      currency: fmv.currency,
    };
  }
  if (e.gross) return e.gross;
  const price = e.price as Money;
  return {
    amount: dec(price.amount)
      .times(dec(e.quantity as string))
      .toFixed(),
    currency: price.currency,
  };
}

/** Steps 4 to 6 and the year-end rows of step 8, for one leva rounding policy. */
function walk(
  prepared: DatedEvent[],
  taxYear: number,
  rates: RateTable,
  policy: LevaCostRounding,
): WalkOutput {
  const issues: Issue[] = [];
  const uses = new Map<OpenQuestionId, Set<string>>();
  const markUse = (id: OpenQuestionId, eventId: string): void => {
    let ids = uses.get(id);
    if (!ids) {
      ids = new Set();
      uses.set(id, ids);
    }
    ids.add(eventId);
  };
  const firstDay = `${taxYear}-01-01`;
  const holdings = new Map<string, HoldingState>();
  const instruments = new Map<string, Instrument>();
  const sales: SaleDetail[] = [];
  const dividendGroups = new Map<string, DividendItem[]>();
  const interestItems: InterestItem[] = [];
  const cryptoTransfersOut: CryptoTransferOut[] = [];
  const cryptoRewards: CryptoReward[] = [];

  const convert = (m: Money, date: string, e: BrokerEvent): Conversion | undefined => {
    const c = toEur(m, date, rates, policy);
    if (!c) {
      const through = rates.coveredThrough(m.currency, date);
      if (through !== undefined && date > through) {
        issues.push(
          issue('blocking', 'rates-not-yet-loaded', { currency: m.currency, date, through }, e.source),
        );
      } else {
        issues.push(issue('blocking', 'missing-rate', { currency: m.currency, date }, e.source));
      }
    }
    return c;
  };

  // Marks the open questions that a lot feeds into the results.
  const markLots = (lots: LotRecord[]): void => {
    for (const lot of lots) {
      if (lot.eventType === 'REWARD') {
        markUse('crypto-rewards', lot.eventId); // OPEN QUESTION: crypto-rewards
        continue; // cost 0: nothing was converted
      }
      if (lot.date < EURO_START) markUse('leva-cost-rounding', lot.eventId);
      if (lot.conversions.some((c) => c.quote?.noRateDay)) markUse('no-rate-day', lot.eventId);
      if (lot.eventType === 'VEST' || lot.eventType === 'ESPP_PURCHASE')
        markUse('employee-share-cost', lot.eventId);
    }
  };

  /**
   * A fee paid in a third coin: those coins leave their holding at its average cost, and that cost is returned to be
   * added to the trade (OPEN QUESTION: crypto-fee-coin). No gain or loss on the fee coin. Undefined after an issue.
   */
  const takeFeeCoin = (e: BrokerEvent, date: string): FeeCoinDetail | undefined => {
    const fee = e.feeCoin as NonNullable<BrokerEvent['feeCoin']>;
    const key = instrumentKey(fee.instrument);
    instruments.set(key, { ...definedOnly(fee.instrument), ...instruments.get(key) } as Instrument);
    const label = instrumentLabel(fee.instrument);
    const h = holdings.get(key);
    const quantity = dec(fee.quantity);
    if (!h || quantity.greaterThan(h.quantity)) {
      issues.push(
        issue(
          'blocking',
          'holding-negative',
          { instrument: label, date, quantity: h ? h.quantity.toFixed() : '0' },
          e.source,
        ),
      );
      return undefined;
    }
    const lotsBefore = [...h.lots];
    const removed = removeShares(h, quantity, e.source.broker);
    if (date >= firstDay) {
      markLots(lotsBefore);
      markUse('crypto-fee-coin', e.id);
    }
    return { coin: label, quantity: quantity.toFixed(), costEur: removed.costEur.toFixed() };
  };

  const splits = planSplits(prepared);
  // OPEN QUESTION: same-day-order
  const assumedOrder = assumedOrderSales(prepared);

  for (const { event: e, date } of prepared) {
    if (assumedOrder.has(e.id)) markUse('same-day-order', e.id);
    const instrument = e.instrument;
    if (instrument) {
      const key = instrumentKey(instrument);
      // Details missing on one event (country, kind, name) are taken from other events of the same instrument.
      instruments.set(key, { ...definedOnly(instrument), ...instruments.get(key) } as Instrument);
    }
    if (e.type === 'BUY' || e.type === 'VEST' || e.type === 'ESPP_PURCHASE') {
      const key = instrumentKey(instrument as Instrument);
      const h = holdings.get(key) ?? emptyHolding(instruments.get(key) as Instrument);
      holdings.set(key, h);
      const quantity = dec(e.quantity as string);
      const gross = grossOf(e);
      const parts: Money[] = [gross];
      if (e.type === 'BUY' && isNonZero(e.fees)) parts.push(e.fees);
      const label = instrumentLabel(instrument as Instrument);
      const lot: LotRecord = {
        eventId: e.id,
        source: e.source,
        date,
        quantity: quantity.toFixed(),
        costOriginal: { amount: '0', currency: gross.currency },
        conversions: [],
        eventType: e.type,
      };
      let mixed = false;
      const crypto = isCrypto(instruments.get(key));
      // A coin is held in euro whatever the statement's currency was (leva before 2026): its cost is not shown in a
      // foreign currency anywhere, so mixed currencies are harmless.
      if (!crypto && !h.quantity.isZero() && h.currency !== gross.currency) {
        mixed = true;
        issues.push(
          issue(
            'blocking',
            'mixed-currency-holding',
            { instrument: label, currencies: `${h.currency},${gross.currency}` },
            e.source,
          ),
        );
      }
      const conversions = parts.map((m) => convert(m, date, e));
      const feeCoin = e.feeCoin !== undefined ? takeFeeCoin(e, date) : undefined;
      if (mixed || conversions.some((c) => c === undefined) || (e.feeCoin !== undefined && !feeCoin)) {
        // The run is blocked; keep the quantity so that later events do not cascade into false issues.
        addPurchase(h, lot, quantity, new Dec(0), new Dec(0), crypto ? 'EUR' : gross.currency);
        continue;
      }
      const done = conversions as Conversion[];
      lot.conversions = done;
      let costEur = done.reduce((sum, c) => sum.plus(dec(c.eur)), new Dec(0));
      if (feeCoin) {
        costEur = costEur.plus(dec(feeCoin.costEur));
        lot.feeCoin = feeCoin;
      }
      if (crypto) {
        lot.costOriginal = { amount: costEur.toFixed(), currency: 'EUR' };
        addPurchase(h, lot, quantity, costEur, costEur, 'EUR');
        continue;
      }
      // OPEN QUESTION: fee-other-currency (a fee in another currency is shown in the currency of the price)
      let costOriginal = dec(gross.amount);
      const fee = parts[1];
      if (fee) {
        let amount = fee.amount;
        if (fee.currency !== gross.currency) {
          // Both rates exist: the conversions to euro above needed them.
          amount = toCurrency(fee, gross.currency, date, rates) as string;
          lot.convertedFee = { fee, amount };
        }
        costOriginal = costOriginal.plus(dec(amount));
      }
      lot.costOriginal = { amount: costOriginal.toFixed(), currency: gross.currency };
      addPurchase(h, lot, quantity, costEur, costOriginal, gross.currency);
    } else if (e.type === 'SELL') {
      const key = instrumentKey(instrument as Instrument);
      const label = instrumentLabel(instrument as Instrument);
      const h = holdings.get(key);
      const quantity = dec(e.quantity as string);
      if (!h || quantity.greaterThan(h.quantity)) {
        issues.push(
          issue(
            'blocking',
            'holding-negative',
            { instrument: label, date, quantity: h ? h.quantity.toFixed() : '0' },
            e.source,
          ),
        );
        continue;
      }
      const lotsBefore = [...h.lots];
      const removed = removeShares(h, quantity, e.source.broker);
      const feeCoin = e.feeCoin !== undefined ? takeFeeCoin(e, date) : undefined;
      if (date < firstDay) continue;
      if (e.feeCoin !== undefined && !feeCoin) continue;
      // OPEN QUESTION: sale-fees
      const parts: Money[] = [grossOf(e)];
      if (isNonZero(e.fees)) {
        parts.push({ amount: dec(e.fees.amount).negated().toFixed(), currency: e.fees.currency });
      }
      const conversions = parts.map((m) => convert(m, date, e));
      if (conversions.some((c) => c === undefined)) continue;
      const done = conversions as Conversion[];
      const salePriceEur = round2(
        done.reduce((sum, c) => sum.plus(dec(c.eur)), new Dec(0)).minus(dec(feeCoin?.costEur ?? '0')),
      );
      const costEur = round2(removed.costEur);
      sales.push({
        ...(feeCoin ? { feeCoin } : {}),
        eventId: e.id,
        source: e.source,
        date,
        instrumentKey: key,
        instrument: instruments.get(key) as Instrument,
        quantity: quantity.toFixed(),
        salePrice: { conversions: done, eur: fmt2(salePriceEur) },
        cost: {
          averageEurPerShareBefore: removed.averageEurPerShare.toFixed(),
          holdingQuantityBefore: removed.quantityBefore.toFixed(),
          eur: fmt2(costEur),
        },
        gain: fmt2(salePriceEur.minus(costEur)),
      });
      markLots(lotsBefore);
      if (done.some((c) => c.quote?.noRateDay)) markUse('no-rate-day', e.id);
      if (isNonZero(e.fees)) markUse('sale-fees', e.id);
      if (isCrypto(instruments.get(key))) markUse('crypto-cost-method', e.id); // OPEN QUESTION: crypto-cost-method
    } else if (e.type === 'REWARD') {
      // OPEN QUESTION: crypto-rewards (default: the coins enter at cost 0 and are taxed in full when sold)
      const key = instrumentKey(instrument as Instrument);
      const h = holdings.get(key) ?? emptyHolding(instruments.get(key) as Instrument);
      holdings.set(key, h);
      const quantity = dec(e.quantity as string);
      const lot: LotRecord = {
        eventId: e.id,
        source: e.source,
        date,
        quantity: quantity.toFixed(),
        costOriginal: { amount: '0', currency: 'EUR' },
        conversions: [],
        eventType: e.type,
      };
      addPurchase(h, lot, quantity, new Dec(0), new Dec(0), 'EUR');
      if (yearOf(date) === taxYear) {
        cryptoRewards.push({
          eventId: e.id,
          source: e.source,
          date,
          coin: instrumentLabel(instrument as Instrument),
          quantity: quantity.toFixed(),
        });
        markUse('crypto-rewards', e.id);
      }
    } else if (e.type === 'TRANSFER_OUT') {
      // OPEN QUESTION: crypto-transfer-out (default: a move to the user's own wallet, not a sale)
      const key = instrumentKey(instrument as Instrument);
      const label = instrumentLabel(instrument as Instrument);
      const h = holdings.get(key);
      const quantity = dec(e.quantity as string);
      if (!h || quantity.greaterThan(h.quantity)) {
        issues.push(
          issue(
            'blocking',
            'holding-negative',
            { instrument: label, date, quantity: h ? h.quantity.toFixed() : '0' },
            e.source,
          ),
        );
        continue;
      }
      const lotsBefore = [...h.lots];
      const removed = removeShares(h, quantity, e.source.broker);
      if (date < firstDay) continue;
      markLots(lotsBefore);
      markUse('crypto-transfer-out', e.id);
      cryptoTransfersOut.push({
        eventId: e.id,
        source: e.source,
        date,
        coin: label,
        quantity: quantity.toFixed(),
        costEur: fmt2(removed.costEur),
      });
    } else if (e.type === 'NETWORK_FEE') {
      // OPEN QUESTION: crypto-network-fee (default: the cost stays with the coins that remain)
      const key = instrumentKey(instrument as Instrument);
      const label = instrumentLabel(instrument as Instrument);
      const h = holdings.get(key);
      const quantity = dec(e.quantity as string);
      if (!h || quantity.greaterThan(h.quantity)) {
        issues.push(
          issue(
            'blocking',
            'holding-negative',
            { instrument: label, date, quantity: h ? h.quantity.toFixed() : '0' },
            e.source,
          ),
        );
        continue;
      }
      removeQuantityKeepCost(h, quantity, e.source.broker);
      if (date >= firstDay) markUse('crypto-network-fee', e.id);
    } else if (e.type === 'TOKEN_MIGRATION') {
      // OPEN QUESTION: crypto-token-migration (answer "rename": the holding and its cost move to the new ticker)
      const migrateTo = e.migrateTo as NonNullable<BrokerEvent['migrateTo']>;
      const fromKey = instrumentKey(instrument as Instrument);
      const toKey = instrumentKey(migrateTo.instrument);
      instruments.set(toKey, {
        ...definedOnly(migrateTo.instrument),
        ...instruments.get(toKey),
      } as Instrument);
      const label = instrumentLabel(instrument as Instrument);
      const h = holdings.get(fromKey);
      const quantity = dec(e.quantity as string);
      if (!h || quantity.greaterThan(h.quantity)) {
        issues.push(
          issue(
            'blocking',
            'holding-negative',
            { instrument: label, date, quantity: h ? h.quantity.toFixed() : '0' },
            e.source,
          ),
        );
        continue;
      }
      const lotsBefore = [...h.lots];
      const removed = removeShares(h, quantity, e.source.broker);
      const target = holdings.get(toKey) ?? emptyHolding(instruments.get(toKey) as Instrument);
      holdings.set(toKey, target);
      const newQuantity = dec(migrateTo.quantity);
      addPurchase(
        target,
        {
          eventId: e.id,
          source: e.source,
          date,
          quantity: newQuantity.toFixed(),
          costOriginal: { amount: removed.costEur.toFixed(), currency: 'EUR' },
          conversions: [],
          eventType: e.type,
        },
        newQuantity,
        removed.costEur,
        removed.costEur,
        'EUR',
      );
      markLots(lotsBefore);
      markUse('crypto-token-migration', e.id);
    } else if (e.type === 'DIVIDEND') {
      if (date < firstDay) continue;
      const gross = convert(e.gross as Money, date, e);
      const tax = convert(e.taxWithheld as Money, date, e);
      if (!gross || !tax) continue;
      const key = instrumentKey(instrument as Instrument);
      const items = dividendGroups.get(key) ?? [];
      items.push({ eventId: e.id, source: e.source, date, gross, tax });
      dividendGroups.set(key, items);
      if (gross.quote?.noRateDay || tax.quote?.noRateDay) markUse('no-rate-day', e.id);
    } else if (e.type === 'INTEREST') {
      if (date < firstDay) continue;
      const gross = convert(e.gross as Money, date, e);
      const taxMoney = e.taxWithheld && dec(e.taxWithheld.amount).greaterThan(0) ? e.taxWithheld : undefined;
      const tax = taxMoney ? convert(taxMoney, date, e) : undefined;
      if (!gross || (taxMoney && !tax)) continue;
      const kind = e.interestKind as InterestKind;
      const item: InterestItem = {
        eventId: e.id,
        source: e.source,
        date,
        payer: instruments.get(instrumentKey(instrument as Instrument)) as Instrument,
        kind,
        gross,
      };
      if (tax) item.tax = tax;
      interestItems.push(item);
      if (gross.quote?.noRateDay || tax?.quote?.noRateDay) markUse('no-rate-day', e.id);
      // OPEN QUESTION: broker-interest-taxable
      if (kind === 'broker-cash') markUse('broker-interest-taxable', e.id);
      // OPEN QUESTION: lending-interest-code
      if (kind === 'securities-lending') markUse('lending-interest-code', e.id);
    } else if (e.type === 'SPLIT') {
      const group = splits.get(e);
      if (!group) continue; // another report of a split applied at its first one
      const h = holdings.get(instrumentKey(instrument as Instrument));
      const label = instrumentLabel(instrument as Instrument);
      const mismatch = (report: BrokerEvent, expected: string, actual: string): void => {
        issues.push(
          issue('blocking', 'split-mismatch', { instrument: label, expected, actual }, report.source),
        );
      };
      if (group.conflict) {
        issues.push(issue('blocking', 'split-conflict', { instrument: label, date: group.date }, e.source));
        continue;
      }
      // A split applies to whatever is held on that day (it is at the start of its day).
      if (!h || !h.quantity.greaterThan(0)) {
        const expected = e.splitRatio !== undefined ? '> 0' : splitRatioOf(e).from.toFixed();
        mismatch(e, expected, '0');
        continue;
      }
      const counts = group.reports
        .filter((r) => r.splitRatio === undefined)
        .map((r) => ({
          report: r,
          broker: r.source.broker,
          before: splitRatioOf(r).from,
          after: splitRatioOf(r).to,
        }));
      const failed = applySplit(h, group.ratio, counts, group.reports.length > 1);
      if (failed) {
        const { report } = failed.count as (typeof counts)[number];
        const actual = failed.own.greaterThan(0) ? failed.own : h.quantity;
        mismatch(report, failed.count.before.toFixed(), actual.toFixed());
        continue;
      }
      if (group.reports.length > 1) {
        const params = { instrument: label, date: group.date, count: String(group.reports.length) };
        issues.push(issue('warning', 'split-counted-once', params, e.source));
      }
    }
    // FEE, CASH, INTERNAL_TRANSFER, and INTEREST before the tax year are ignored on purpose.
  }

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
  for (const [key, h] of holdings) {
    if (h.quantity.lessThanOrEqualTo(0)) continue;
    const instrument = instruments.get(key) as Instrument;
    if (instrument.kind === 'fund') continue;
    if (isCrypto(instrument)) {
      // OPEN QUESTION: crypto-holdings-declaration (information only, not in Appendix 8)
      markLots(h.lots);
      for (const lot of h.lots) markUse('crypto-holdings-declaration', lot.eventId);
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
    markLots(h.lots);
    // OPEN QUESTION: app8-part1-grouping
    if (h.lots.length > 1) for (const lot of h.lots) markUse('app8-part1-grouping', lot.eventId);
    // OPEN QUESTION: etf-in-appendix8
    if (instrument.kind === 'etf') for (const lot of h.lots) markUse('etf-in-appendix8', lot.eventId);
    // OPEN QUESTION: fee-other-currency
    for (const lot of h.lots) if (lot.convertedFee) markUse('fee-other-currency', lot.eventId);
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
      })),
    });
  }
  holdingRows.sort((a, b) => compareStrings(a.instrument.symbol, b.instrument.symbol));
  cryptoHoldingRows.sort((a, b) => compareStrings(a.coin, b.coin));

  // Appendix 8 Part III: dividends, one row per payer.
  const dividendRows: DividendRow[] = [];
  for (const [key, items] of dividendGroups) {
    const instrument = instruments.get(key) as Instrument;
    const country = requireCountry(instrument, items[0]?.source);
    const gross = round2(items.reduce((sum, item) => sum.plus(dec(item.gross.eur)), new Dec(0)));
    const foreignTax = round2(items.reduce((sum, item) => sum.plus(dec(item.tax.eur)), new Dec(0)));
    const bgTax = round2(gross.times(supportedTaxYears[taxYear]?.dividendTaxRate ?? '0'));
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
  for (const item of interestItems) {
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
    const bgTax = round2(gross.times(supportedTaxYears[taxYear]?.interestTaxRate ?? '0'));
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
    for (const item of items) markUse('interest-credit-cap', item.eventId);
  }
  interestCredits.sort((a, b) => compareStrings(a.country, b.country));

  for (const { instrument, source } of missingCountry.values()) {
    issues.push(issue('blocking', 'missing-country', { instrument: instrumentLabel(instrument) }, source));
  }

  return {
    issues,
    sales,
    holdings: holdingRows,
    cryptoHoldings: cryptoHoldingRows,
    cryptoTransfersOut,
    cryptoRewards,
    dividends: dividendRows,
    interest: interestItems,
    interestCredits,
    uses,
  };
}

function definedOnly(i: Instrument): Partial<Instrument> {
  return Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined)) as Partial<Instrument>;
}

function buildAppendix5(sales: SaleDetail[], code: Appendix5Table2['code'] = '508'): Appendix5Table2 {
  const field = (pick: (s: SaleDetail) => Dec | undefined): FieldValue => {
    let total = new Dec(0);
    const contributors: string[] = [];
    for (const s of sales) {
      const v = pick(s);
      if (v !== undefined) {
        total = total.plus(v);
        contributors.push(s.eventId);
      }
    }
    return { value: fmt2(total), contributors };
  };
  return {
    code,
    salePrice: field((s) => dec(s.salePrice.eur)),
    acquisitionCost: field((s) => dec(s.cost.eur)),
    profit: field((s) => (dec(s.gain).greaterThan(0) ? dec(s.gain) : undefined)),
    loss: field((s) => (dec(s.gain).lessThan(0) ? dec(s.gain).abs() : undefined)),
  };
}

function buildAppendix6(items: InterestItem[]): Appendix6Interest {
  let total = new Dec(0);
  const contributors: string[] = [];
  for (const item of items) {
    total = total.plus(dec(item.gross.eur));
    contributors.push(item.eventId);
  }
  return { code: '603', gross: { value: fmt2(round2(total)), contributors }, items };
}

export function calculate(input: CalcInput): CalcResult {
  const options = input.options ?? defaultCalcOptions;
  const { taxYear, rates } = input;
  if (!supportedTaxYears[taxYear]) {
    return {
      status: 'blocked',
      issues: [issue('blocking', 'unsupported-tax-year', { year: String(taxYear) })],
    };
  }

  const prepared = prepare(input.events, taxYear);
  const chosen = walk(prepared.events, taxYear, rates, options.levaCostRounding);
  const all = [...prepared.issues, ...chosen.issues];
  const blocking = all.filter((i) => i.severity === 'blocking');
  const warnings = all.filter((i) => i.severity === 'warning');
  if (blocking.length > 0) {
    return { status: 'blocked', issues: [...blocking, ...warnings] };
  }

  const shareSales = chosen.sales.filter((s) => !isCrypto(s.instrument));
  const cryptoSales = chosen.sales.filter((s) => isCrypto(s.instrument));
  const appendix5 = buildAppendix5(shareSales, '508');
  const appendix5Crypto = buildAppendix5(cryptoSales, '5082');
  // The tax base adds both rows, so the effect of a rounding policy is measured on both together.
  const baseOf = (sales: SaleDetail[]): Appendix5Table2 => buildAppendix5(sales);
  const combined = baseOf(chosen.sales);
  const levaRoundingImpact: LevaRoundingImpact[] = [];
  for (const policy of ALL_POLICIES) {
    if (policy === options.levaCostRounding) continue;
    const other = baseOf(walk(prepared.events, taxYear, rates, policy).sales);
    const diff = (a: FieldValue, b: FieldValue): string => fmt2(dec(a.value).minus(dec(b.value)));
    levaRoundingImpact.push({
      policy,
      salePrice: diff(other.salePrice, combined.salePrice),
      acquisitionCost: diff(other.acquisitionCost, combined.acquisitionCost),
      profit: diff(other.profit, combined.profit),
      loss: diff(other.loss, combined.loss),
    });
  }

  const openQuestionsUsed: OpenQuestionUse[] = [];
  for (const q of openQuestions) {
    const ids = chosen.uses.get(q.id);
    if (!ids || ids.size === 0) continue;
    openQuestionsUsed.push({
      id: q.id,
      option: q.id === 'leva-cost-rounding' ? options.levaCostRounding : q.defaultOption,
      eventIds: [...ids],
    });
  }

  return {
    status: 'ok',
    taxYear,
    options,
    issues: warnings,
    appendix5,
    appendix5Crypto,
    sales: chosen.sales,
    appendix8Part1: chosen.holdings,
    cryptoHoldings: chosen.cryptoHoldings,
    cryptoTransfersOut: chosen.cryptoTransfersOut,
    cryptoRewards: chosen.cryptoRewards,
    appendix8Part3: chosen.dividends,
    appendix6: buildAppendix6(chosen.interest),
    appendix9Part2: chosen.interestCredits,
    openQuestionsUsed,
    levaRoundingImpact,
  };
}

/** Which rate series the events need: every non-EUR, non-BGN currency, for every year from the earliest event to taxYear. */
export function requiredRates(events: BrokerEvent[], taxYear: number): RateNeed[] {
  const currencies = new Set<string>();
  let firstYear = taxYear;
  for (const e of events) {
    let year: number;
    try {
      year = yearOf(sofiaDate(e.time));
    } catch {
      continue;
    }
    if (year > taxYear) continue;
    firstYear = Math.min(firstYear, year);
    for (const m of [e.price, e.gross, e.fees, e.taxWithheld, e.fmv]) {
      if (m && m.asset !== 'crypto' && m.currency !== 'EUR' && m.currency !== 'BGN')
        currencies.add(m.currency);
    }
  }
  const needs: RateNeed[] = [];
  for (const currency of [...currencies].sort()) {
    for (let year = firstYear; year <= taxYear; year++) needs.push({ currency, year });
  }
  return needs;
}
