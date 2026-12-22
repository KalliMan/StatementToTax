// Made-up files for one share (ACME) held at Trading 212, Interactive Brokers and typed in by hand, used by the unit
// tests and the browser tests. Everything is in euro, so no exchange rate is involved. Weighted average: 10 bought for
// €1000 + 20 for €5000 + 10 for €2000 = 40 shares for €8000. Sales: 15 for €4500 (gain €1500), 5 for €750 (loss €250).
import type { ManualLot } from '../brokers/manual/types';

const t212Header =
  'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Result,' +
  'Currency (Result),Total,Currency (Total),Withholding tax,Currency (Withholding tax),Notes,ID,' +
  'Currency conversion fee,Currency (Currency conversion fee)';

/** Trading 212: buys 10 in 2025 at €100, sells 15 in May 2026 at €300 (more than it ever bought itself). */
export const t212Csv = [
  t212Header,
  'Market buy,2025-03-04 14:30:00,US0000000001,ACME,Acme Corp,10,100.00,EUR,1.00,,EUR,1000.00,EUR,,,,T1,,',
  'Market sell,2026-05-04 14:30:00,US0000000001,ACME,Acme Corp,15,300.00,EUR,1.00,,EUR,4500.00,EUR,,,,T2,,',
].join('\n');

const ibkrTradesHeader =
  'Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,' +
  'Comm/Fee,Basis,Realized P/L,MTM P/L,Code';

/** Interactive Brokers: buys 10 in February 2026 at €200, sells 5 in June 2026 at €150. */
export const ibkrCsv = [
  'Statement,Header,Field Name,Field Value',
  'Statement,Data,BrokerName,Interactive Brokers (Example)',
  'Statement,Data,Period,"January 1, 2026 - December 31, 2026"',
  ibkrTradesHeader,
  'Trades,Data,Order,Stocks,EUR,ACME,"2026-02-10, 11:00:00",10,200,200,-2000,0,2000,0,0,O',
  'Trades,Data,Order,Stocks,EUR,ACME,"2026-06-10, 11:00:00",-5,150,150,750,0,-1000,-250,0,C',
  'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity,Mult,Cost Price,Cost Basis,Close Price,Value,Unrealized P/L,Code',
  'Open Positions,Data,Summary,Stocks,EUR,ACME,5,1,200,1000,150,750,-250,',
  'Financial Instrument Information,Header,Asset Category,Symbol,Description,Conid,Security ID,Underlying,Listing Exch,Multiplier,Type,Code',
  'Financial Instrument Information,Data,Stocks,ACME,ACME CORP,1,US0000000001,,NYSE,1,COMMON,',
].join('\n');

/** Typed in by hand: 20 bought in January 2025 for €5000 in total. */
export const lot: ManualLot = {
  id: 'lot-1',
  kind: 'lot',
  label: 'ACME',
  isin: 'US0000000001',
  country: 'US',
  instrumentKind: 'share',
  date: '2025-01-15',
  currency: 'EUR',
  quantity: '20',
  totalCost: '5000',
};
