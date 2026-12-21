/** What the reader does with one `Operation` of the Binance Transaction History (step 14, decision 2). */
export type Handling =
  | { kind: 'trade'; fee: boolean; dust: boolean }
  | { kind: 'deposit' }
  | { kind: 'withdraw' }
  | { kind: 'reward' }
  | { kind: 'internal' } // a move between the user's own wallets: no event, the two sides must net to zero
  | { kind: 'ignore' } // fiat deposit or withdrawal: no crypto event
  | { kind: 'unsupported' };

const TRADE = [
  'Transaction Buy',
  'Transaction Spend',
  'Transaction Sold',
  'Transaction Revenue',
  'Transaction Related',
  'Buy',
  'Sell',
  'Binance Convert',
  'Large OTC trading',
];
const FEE = ['Transaction Fee', 'Fee', 'BNB Fee Deduction'];
const DUST = ['Small Assets Exchange BNB', 'Small assets exchange BNB'];
const DEPOSIT = ['Deposit'];
const WITHDRAW = ['Withdraw', 'Send'];
const FIAT_MOVES = ['Fiat Deposit', 'Fiat Withdraw', 'Fiat Withdrawal'];
const REWARD = [
  'Simple Earn Flexible Interest',
  'Simple Earn Locked Rewards',
  'Staking Rewards',
  'ETH 2.0 Staking Rewards',
  'Distribution',
  'Airdrop Assets',
  'BNB Vault Rewards',
  'Launchpool Interest',
  'Launchpool Airdrop',
  'Commission Rebate',
  'Cashback Voucher',
  'Savings Interest',
  'Simple Earn Flexible Airdrop',
  'Megadrop Rewards',
];
const INTERNAL = [
  'transfer_in',
  'transfer_out',
  'Simple Earn Flexible Subscription',
  'Simple Earn Flexible Redemption',
  'Simple Earn Locked Subscription',
  'Simple Earn Locked Redemption',
  'Staking Purchase',
  'Staking Redemption',
  'Transfer Between Main and Funding Wallet',
  'Transfer Between Spot Account and UM Futures Account',
  'Transfer Between Spot Account and CM Futures Account',
  'Launchpool Subscription',
  'Launchpool Redemption',
];
const TABLE = new Map<string, Handling>();
const add = (names: string[], h: Handling): void => {
  for (const n of names) TABLE.set(n.toLowerCase(), h);
};
add(TRADE, { kind: 'trade', fee: false, dust: false });
add(FEE, { kind: 'trade', fee: true, dust: false });
add(DUST, { kind: 'trade', fee: false, dust: true });
add(DEPOSIT, { kind: 'deposit' });
add(WITHDRAW, { kind: 'withdraw' });
add(FIAT_MOVES, { kind: 'ignore' });
add(REWARD, { kind: 'reward' });
add(INTERNAL, { kind: 'internal' });

/** The handling of an operation; any account with Margin or Futures in its name, and anything unknown, is unsupported. */
export function classify(operation: string, account: string): Handling {
  const acc = account.toLowerCase();
  if (acc.includes('margin') || acc.includes('futures')) return { kind: 'unsupported' };
  const known = TABLE.get(operation.trim().toLowerCase());
  if (known) return known;
  // Margin, Loan, Liquidation, Futures, P2P, Token Swap, card purchases and anything unknown stop the run.
  return { kind: 'unsupported' };
}
