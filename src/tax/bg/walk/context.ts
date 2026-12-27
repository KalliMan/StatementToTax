import { Dec } from '../../../core/decimal';
import { instrumentKey } from '../../../core/events';
import type { BrokerEvent, Instrument, Money, PayoutKind } from '../../../core/events';
import type { Issue } from '../../../core/issues';
import type { RateTable } from '../../../rates/RateTable';
import { toEur } from '../conversion';
import type { Conversion } from '../conversion';
import type { HoldingState, LotRecord } from '../holdings';
import type { LevaCostRounding, OpenQuestionId } from '../openQuestions';
import type {
  CryptoReward,
  CryptoTransferOut,
  DividendItem,
  InterestItem,
  PayoutItem,
  SaleDetail,
} from '../results';
import { EURO_START } from '../rules';
import { instrumentLabel, issue } from './common';

/** What one pass over the events has collected so far, and the helpers that add to it. */
export class Walk {
  readonly firstDay: string;
  readonly issues: Issue[] = [];
  readonly uses = new Map<OpenQuestionId, Set<string>>();
  readonly holdings = new Map<string, HoldingState>();
  readonly instruments = new Map<string, Instrument>();
  readonly sales: SaleDetail[] = [];
  readonly dividendGroups = new Map<string, DividendItem[]>();
  readonly interestItems: InterestItem[] = [];
  readonly payoutItems: { kind: PayoutKind; item: PayoutItem }[] = [];
  readonly cryptoTransfersOut: CryptoTransferOut[] = [];
  readonly cryptoRewards: CryptoReward[] = [];

  readonly taxYear: number;
  readonly rates: RateTable;
  readonly policy: LevaCostRounding;

  constructor(taxYear: number, rates: RateTable, policy: LevaCostRounding) {
    this.taxYear = taxYear;
    this.rates = rates;
    this.policy = policy;
    this.firstDay = `${taxYear}-01-01`;
  }

  markUse(id: OpenQuestionId, eventId: string): void {
    let ids = this.uses.get(id);
    if (!ids) {
      ids = new Set();
      this.uses.set(id, ids);
    }
    ids.add(eventId);
  }

  /** Details missing on one event (country, kind, name) are taken from other events of the same instrument. */
  learn(instrument: Instrument): string {
    const key = instrumentKey(instrument);
    const defined = Object.fromEntries(Object.entries(instrument).filter(([, v]) => v !== undefined));
    this.instruments.set(key, { ...defined, ...this.instruments.get(key) } as Instrument);
    return key;
  }

  convert(m: Money, date: string, e: BrokerEvent): Conversion | undefined {
    const c = toEur(m, date, this.rates, this.policy);
    if (!c) this.missingRate(m.currency, date, e);
    return c;
  }

  /** Reports that there is no BNB rate for `currency` on `date`: none exists, or it is not shipped yet. */
  missingRate(currency: string, date: string, e: BrokerEvent): void {
    const through = this.rates.coveredThrough(currency, date);
    if (through !== undefined && date > through) {
      this.issues.push(issue('blocking', 'rates-not-yet-loaded', { currency, date, through }, e.source));
    } else {
      this.issues.push(issue('blocking', 'missing-rate', { currency, date }, e.source));
    }
  }

  /**
   * The holding that `quantity` is about to leave. When less than that is held, reports `holding-negative` and
   * returns undefined.
   */
  holdingCovering(
    e: BrokerEvent,
    date: string,
    instrument: Instrument,
    quantity: Dec,
  ): HoldingState | undefined {
    const h = this.holdings.get(instrumentKey(instrument));
    if (h && !quantity.greaterThan(h.quantity)) return h;
    const params = {
      instrument: instrumentLabel(instrument),
      date,
      quantity: h ? h.quantity.toFixed() : '0',
    };
    this.issues.push(issue('blocking', 'holding-negative', params, e.source));
    return undefined;
  }

  /** Marks the open questions that a lot feeds into the results. */
  markLots(lots: LotRecord[]): void {
    for (const lot of lots) {
      if (lot.eventType === 'REWARD') {
        this.markUse('crypto-rewards', lot.eventId); // OPEN QUESTION: crypto-rewards
        continue; // cost 0: nothing was converted
      }
      if (lot.date < EURO_START) this.markUse('leva-cost-rounding', lot.eventId);
      if (lot.conversions.some((c) => c.quote?.noRateDay)) this.markUse('no-rate-day', lot.eventId);
      if (lot.eventType === 'VEST' || lot.eventType === 'ESPP_PURCHASE')
        this.markUse('employee-share-cost', lot.eventId);
    }
  }
}
