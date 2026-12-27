import { sofiaDate, yearOf } from '../../core/dates';
import { dec, fmt2 } from '../../core/decimal';
import type { BrokerEvent } from '../../core/events';
import { assumedOrderSales } from '../../core/order';
import type { DatedEvent } from '../../core/order';
import { planSplits } from '../../core/splits';
import type { RateTable } from '../../rates/RateTable';
import type { RateNeed } from '../../rates/loadRates';
import {
  buildAppendix3,
  buildAppendix5,
  buildAppendix6,
  buildAppendix6Other,
  businessPayoutsOf,
} from './appendices';
import { openQuestions } from './openQuestions';
import type { LevaCostRounding } from './openQuestions';
import { defaultCalcOptions } from './results';
import type {
  Appendix5Table2,
  CalcOptions,
  CalcResult,
  FieldValue,
  LevaRoundingImpact,
  OpenQuestionUse,
  SaleDetail,
} from './results';
import { supportedTaxYears } from './rules';
import { validate } from './validate';
import { purchase, reward } from './walk/acquisitions';
import { isCrypto, issue } from './walk/common';
import { Walk } from './walk/context';
import { networkFee, sale, tokenMigration, transferOut } from './walk/disposals';
import { dividend, interest, payout } from './walk/income';
import { split } from './walk/split';
import { yearEndRows } from './walk/yearEnd';

export interface CalcInput {
  events: BrokerEvent[];
  taxYear: number;
  rates: RateTable;
  options?: CalcOptions;
}

const ALL_POLICIES: LevaCostRounding[] = ['bgn-per-lot', 'eur-per-lot', 'none'];

/** Applies every event in order, then builds the year-end rows, for one leva rounding policy. */
function walkEvents(prepared: DatedEvent[], taxYear: number, rates: RateTable, policy: LevaCostRounding) {
  const walk = new Walk(taxYear, rates, policy);
  const splits = planSplits(prepared);
  // OPEN QUESTION: same-day-order
  const assumedOrder = assumedOrderSales(prepared);

  for (const { event: e, date } of prepared) {
    if (assumedOrder.has(e.id)) walk.markUse('same-day-order', e.id);
    if (e.instrument) walk.learn(e.instrument);
    switch (e.type) {
      case 'BUY':
      case 'VEST':
      case 'ESPP_PURCHASE':
        purchase(walk, e, date);
        break;
      case 'SELL':
        sale(walk, e, date);
        break;
      case 'REWARD':
        reward(walk, e, date);
        break;
      case 'TRANSFER_OUT':
        transferOut(walk, e, date);
        break;
      case 'NETWORK_FEE':
        networkFee(walk, e, date);
        break;
      case 'TOKEN_MIGRATION':
        tokenMigration(walk, e, date);
        break;
      case 'DIVIDEND':
        dividend(walk, e, date);
        break;
      case 'INTEREST':
        interest(walk, e, date);
        break;
      case 'PAYOUT':
        payout(walk, e, date);
        break;
      case 'SPLIT': {
        const group = splits.get(e);
        if (group) split(walk, e, group); // otherwise another report of a split applied elsewhere
        break;
      }
      // FEE, CASH, INTERNAL_TRANSFER, and INTEREST before the tax year are ignored on purpose.
      default:
        break;
    }
  }

  const rows = yearEndRows(walk);
  const { issues, sales, cryptoTransfersOut, cryptoRewards, interestItems, payoutItems, uses } = walk;
  return {
    issues,
    sales,
    cryptoTransfersOut,
    cryptoRewards,
    interest: interestItems,
    payouts: payoutItems,
    uses,
    ...rows,
  };
}

export function calculate(input: CalcInput): CalcResult {
  const options = input.options ?? defaultCalcOptions;
  const { taxYear, rates } = input;
  const rules = supportedTaxYears[taxYear];
  if (!rules) {
    return {
      status: 'blocked',
      issues: [issue('blocking', 'unsupported-tax-year', { year: String(taxYear) })],
    };
  }

  const prepared = validate(input.events, taxYear);
  const chosen = walkEvents(prepared.events, taxYear, rates, options.levaCostRounding);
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
    const other = baseOf(walkEvents(prepared.events, taxYear, rates, policy).sales);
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

  const appendix3 = buildAppendix3(chosen.payouts, rules);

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
    appendix6Other: buildAppendix6Other(chosen.payouts, rules),
    appendix3: appendix3.groups,
    appendix3Total: appendix3.total,
    businessPayouts: businessPayoutsOf(chosen.payouts),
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
