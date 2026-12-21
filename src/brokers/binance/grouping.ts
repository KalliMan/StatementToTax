import { Dec } from '../../core/decimal';

export interface TradeRow {
  line: number;
  operation: string;
  coin: string;
  change: Dec;
  fee: boolean;
  dust: boolean;
}

export interface CoinSide {
  coin: string;
  amount: Dec; // positive: the sum of the rows going that way
  firstLine: number;
}

export interface GroupSides {
  down: CoinSide[]; // coins with negative non-fee rows, in file order
  up: CoinSide[];
  upRows: CoinSide[]; // every positive non-fee row on its own (dust conversions pair them one by one)
  fees: { coin: string; amount: Dec }[];
  badFee: boolean; // a fee row with a positive change (a refund): not understood
  hasDust: boolean;
}

/** Sums the rows of one (User_ID, time, account) group per coin and direction. Zero rows are ignored. */
export function sidesOf(rows: TradeRow[]): GroupSides {
  const down = new Map<string, CoinSide>();
  const up = new Map<string, CoinSide>();
  const upRows: CoinSide[] = [];
  const fees: { coin: string; amount: Dec }[] = [];
  let badFee = false;
  let hasDust = false;
  for (const r of rows) {
    if (r.dust) hasDust = true;
    if (r.change.isZero()) continue;
    if (r.fee) {
      if (r.change.isPositive()) badFee = true;
      else fees.push({ coin: r.coin, amount: r.change.abs() });
      continue;
    }
    if (r.change.isPositive()) upRows.push({ coin: r.coin, amount: r.change, firstLine: r.line });
    const map = r.change.isNegative() ? down : up;
    const have = map.get(r.coin);
    if (have) have.amount = have.amount.plus(r.change.abs());
    else map.set(r.coin, { coin: r.coin, amount: r.change.abs(), firstLine: r.line });
  }
  return { down: [...down.values()], up: [...up.values()], upRows, fees, badFee, hasDust };
}
