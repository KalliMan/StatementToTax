// Which rows of different files are the same security. All files and numbers are made up, and everything is in
// euro, so no exchange rate is involved.
import { describe, expect, it } from 'vitest';
import type { ManualLot } from '../brokers/manual';
import type { BrokerEvent } from '../core/events';
import { bg } from '../i18n/bg';
import { issueMessage } from '../lib/issueText';
import type { CalcResult } from '../tax/bg/results';
import { compute, prepare, resolveSecurities, SEPARATE } from './index';
import type { ComputeOutcome, InputFile, SourcedInstrument, UserAnswers } from './index';

const ISIN1 = 'US0000000001';
const ISIN2 = 'US0000000002';
const ISIN3 = 'US0000000003';

const text = (name: string, lines: string[]): InputFile => ({
  name,
  bytes: new TextEncoder().encode(lines.join('\n')),
});

/** Revolut account statement: `[date, ticker, BUY | SELL, quantity, price]`. It has no ISIN. */
type Trade = [date: string, ticker: string, side: 'BUY' | 'SELL', quantity: number, price: number];
const revolut = (...trades: Trade[]): InputFile =>
  text('revolut.csv', [
    'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
    '2026-01-02T09:00:00.000Z,,CASH TOP-UP,,,EUR 9000,EUR,1.00',
    ...trades.map(
      ([date, ticker, side, quantity, price]) =>
        `${date}T15:00:00.000Z,${ticker},${side} - MARKET,${quantity},EUR ${price},EUR ${quantity * price},EUR,1.00`,
    ),
  ]);

/** Revolut P&L: it is where Revolut's files give ISINs. One sale per ISIN given. */
const pnl = (...rows: [ticker: string, isin: string][]): InputFile =>
  text('pnl.csv', [
    'Income from Sells',
    'Date acquired,Date sold,Symbol,Security name,ISIN,Country,Quantity,Cost basis,Gross proceeds,Gross PnL,Currency',
    ...rows.map(
      ([ticker, isin]) => `2026-01-05,2026-04-01,${ticker},Acme Corp,${isin},US,1,100.00,150.00,50.00,EUR`,
    ),
  ]);

const t212File = (name: string, ...rows: string[]): InputFile =>
  text(name, [
    'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
    ...rows,
  ]);
const t212Trade = (
  side: 'buy' | 'sell',
  date: string,
  isin: string,
  ticker: string,
  quantity: number,
  price: number,
): string =>
  `Market ${side},${date} 10:00:00,${isin},${ticker},Acme Corp,${quantity},${price},EUR,${quantity * price},EUR,${side}-${date}`;
const t212Split = (side: 'close' | 'open', isin: string, quantity: number): string =>
  `Stock split ${side},2026-06-01 06:00:10,${isin},ACME,Acme Corp,${quantity},,,,,`;

/** Interactive Brokers: trades `[date, quantity, price]` of ACME, corporate actions and the positions at the end. */
const ibkr = (
  isin: string,
  trades: [date: string, quantity: number, price: number][],
  held: number,
  actions: string[] = [],
): InputFile =>
  text('ibkr.csv', [
    'Statement,Header,Field Name,Field Value',
    'Statement,Data,Period,"January 1, 2026 - December 31, 2026"',
    'Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,Proceeds,Comm/Fee,Code',
    ...trades.map(
      ([date, quantity, price]) =>
        `Trades,Data,Order,Stocks,EUR,ACME,"${date}, 11:00:00",${quantity},${price},${-quantity * price},0,O`,
    ),
    'Corporate Actions,Header,Asset Category,Currency,Report Date,Date/Time,Description,Quantity,Proceeds,Value,Realized P/L,Code',
    ...actions,
    'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity',
    `Open Positions,Data,Summary,Stocks,EUR,ACME,${held}`,
    'Financial Instrument Information,Header,Asset Category,Symbol,Description,Security ID,Type',
    `Financial Instrument Information,Data,Stocks,ACME,ACME CORP,${isin},COMMON`,
  ]);

const manualLot = (extra: Partial<ManualLot> = {}): ManualLot => ({
  id: 'lot-1',
  kind: 'lot',
  label: 'ACME',
  country: 'US',
  instrumentKind: 'share',
  date: '2026-01-02',
  currency: 'EUR',
  quantity: '1',
  totalCost: '100',
  ...extra,
});

/** The answers that give every security of these files the country US, whatever its suffix. */
const US = (...symbols: string[]): Record<string, string> =>
  Object.fromEntries(['ACME', ...symbols].map((symbol) => [symbol.toUpperCase(), 'US']));

async function run(
  files: InputFile[],
  answers: Partial<UserAnswers> = {},
  manual: ManualLot[] = [],
): Promise<ComputeOutcome> {
  return compute(prepare(files, 2026, manual), { countries: US(), ...answers });
}

type OkResult = Extract<CalcResult, { status: 'ok' }>;
function ok(outcome: ComputeOutcome): OkResult {
  if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
  return outcome.result;
}

const app5 = (r: OkResult) => [
  r.appendix5.salePrice.value,
  r.appendix5.acquisitionCost.value,
  r.appendix5.profit.value,
  r.appendix5.loss.value,
];
const holdings = (r: OkResult) => r.appendix8Part1.map((h) => [h.instrument.symbol, h.quantity, h.costEur]);
const questions = (outcome: ComputeOutcome) =>
  (outcome.securityQuestions ?? []).map((q) => ({
    id: q.id,
    reason: q.reason,
    targets: q.targets.map((t) => t.key),
    suggested: q.suggested,
  }));

describe('a file without ISIN and a broker with one', () => {
  // Revolut: 2 for €200, later 1 sold for €150. Trading 212: 3 for €600, 1 sold for €300.
  const files = [
    revolut(['2026-01-05', 'ACME', 'BUY', 2, 100], ['2026-04-01', 'ACME', 'SELL', 1, 150]),
    t212File(
      't212.csv',
      t212Trade('buy', '2026-02-02', ISIN1, 'ACME', 3, 200),
      t212Trade('sell', '2026-03-02', ISIN1, 'ACME', 1, 300),
    ),
  ];
  const id = 'ACME|broker:revolut|ACME';

  it('asks, with "the same" suggested, and calculates nothing until the answer', async () => {
    const outcome = await run(files);
    expect(outcome.status).toBe('needs-input');
    if (outcome.status !== 'needs-input') return;
    expect(outcome.countryQuestions).toEqual([]); // they come after this question
    expect(questions(outcome)).toEqual([
      { id, reason: 'no-isin', targets: [`isin:${ISIN1}`], suggested: `isin:${ISIN1}` },
    ]);
    expect(outcome.securityQuestions?.[0]?.subject).toMatchObject({ symbol: 'ACME', brokers: ['revolut'] });
    expect(outcome.securityQuestions?.[0]?.targets[0]).toMatchObject({
      isin: ISIN1,
      brokers: ['trading212'],
    });
  });

  it('"the same": one weighted average, and the question stays with its answer', async () => {
    const outcome = await run(files, { securities: { [id]: `isin:${ISIN1}` } });
    const result = ok(outcome);
    // 5 shares for €800 = €160 each. March: 300 − 160 = 140 gain. April: 150 − 160 = 10 loss. 3 left for €480.
    expect(app5(result)).toEqual(['450.00', '320.00', '140.00', '10.00']);
    expect(holdings(result)).toEqual([['ACME', '3', '480.00']]);
    expect(result.appendix8Part1[0]?.instrument.isin).toBe(ISIN1);
    expect(questions(outcome)).toHaveLength(1);
    // One security, so one country question, though two files name it.
    expect(outcome.status === 'ok' ? outcome.countryQuestions.map((q) => q.symbol) : null).toEqual(['ACME']);
  });

  it('"separate": two holdings, two country questions and separate sales', async () => {
    const answers = { securities: { [id]: SEPARATE } };
    const asked = await compute(prepare(files, 2026), { countries: {}, ...answers });
    expect(asked.status === 'needs-input' ? asked.countryQuestions.map((q) => q.symbol) : null).toEqual([
      'ACME (US0000000001)',
      'ACME (revolut)',
    ]);

    const result = ok(await run(files, { ...answers, countries: US('ACME (revolut)', `ACME (${ISIN1})`) }));
    // Trading 212: 3 for €600, so 300 − 200 = 100 gain. Revolut: 2 for €200, so 150 − 100 = 50 gain.
    expect(app5(result)).toEqual(['450.00', '300.00', '150.00', '0.00']);
    expect(holdings(result)).toEqual([
      ['ACME (US0000000001)', '2', '400.00'],
      ['ACME (revolut)', '1', '100.00'],
    ]);
  });

  it('does not accept an answer that is not an earlier security of the ticker', async () => {
    const outcome = await run(files, { securities: { [id]: 'isin:US9999999999' } });
    expect(outcome.status).toBe('needs-input');
    expect(questions(outcome)).toHaveLength(1);
  });

  it('asks nothing when the Revolut P&L gives the same ISIN', async () => {
    const outcome = await run([...files, pnl(['ACME', ISIN1])]);
    expect(app5(ok(outcome))).toEqual(['450.00', '320.00', '140.00', '10.00']);
    expect(outcome.securityQuestions).toBeUndefined();
  });
});

describe('brokers that give ISINs', () => {
  const t212 = t212File(
    't212.csv',
    t212Trade('buy', '2026-02-02', ISIN1, 'ACME', 3, 200),
    t212Trade('sell', '2026-03-02', ISIN1, 'ACME', 1, 300),
  );

  it('asks nothing when they give the same one', async () => {
    const outcome = await run([t212, ibkr(ISIN1, [['2026-01-06', 1, 100]], 1)]);
    // 4 shares for €700 = €175 each; 1 sold for €300.
    expect(app5(ok(outcome))).toEqual(['300.00', '175.00', '125.00', '0.00']);
    expect(outcome.securityQuestions).toBeUndefined();
  });

  const two = [t212, ibkr(ISIN2, [['2026-01-06', 1, 100]], 1)];
  const id = `ACME|isin:${ISIN1}`; // the second ISIN by its first event

  it('asks about two ISINs of one ticker, with nothing suggested', async () => {
    expect(questions(await run(two))).toEqual([
      { id, reason: 'other-isin', targets: [`isin:${ISIN2}`], suggested: undefined },
    ]);
  });

  it('"the same": one holding under the ISIN of the latest event', async () => {
    const result = ok(await run(two, { securities: { [id]: `isin:${ISIN2}` } }));
    expect(app5(result)).toEqual(['300.00', '175.00', '125.00', '0.00']);
    expect(holdings(result)).toEqual([['ACME', '3', '525.00']]);
    expect(result.appendix8Part1[0]?.instrument.isin).toBe(ISIN1);
  });

  it('"separate": each ticker is followed by its ISIN, which is not printed twice', async () => {
    const countries = US(`ACME (${ISIN1})`, `ACME (${ISIN2})`);
    const result = ok(await run(two, { securities: { [id]: SEPARATE }, countries }));
    expect(holdings(result)).toEqual([
      ['ACME (US0000000001)', '2', '400.00'],
      ['ACME (US0000000002)', '1', '100.00'],
    ]);

    const oversold = t212File('t212.csv', t212Trade('sell', '2026-03-02', ISIN1, 'ACME', 1, 300));
    const blocked = await run([oversold, two[1] as InputFile], { securities: { [id]: SEPARATE }, countries });
    expect(blocked.status === 'blocked' ? blocked.issues[0]?.params['instrument'] : null).toBe(
      'ACME (US0000000001)',
    );
    expect(questions(blocked)).toHaveLength(1); // the answer that led here can be changed
  });
});

describe('an ISIN that changed at one broker', () => {
  const id = `ACME|isin:${ISIN2}`;
  const same = { securities: { [id]: `isin:${ISIN1}` } };

  it('asks when the file has no split, then uses one average', async () => {
    const file = t212File(
      't212.csv',
      t212Trade('buy', '2026-01-05', ISIN1, 'ACME', 3, 100),
      t212Trade('buy', '2026-02-02', ISIN2, 'ACME', 1, 200),
      t212Trade('sell', '2026-03-02', ISIN2, 'ACME', 2, 300),
    );
    expect(questions(await run([file]))).toEqual([
      { id, reason: 'other-isin', targets: [`isin:${ISIN1}`], suggested: undefined },
    ]);
    // 4 shares for €500 = €125 each; 2 sold for €600.
    const result = ok(await run([file], same));
    expect(app5(result)).toEqual(['600.00', '250.00', '350.00', '0.00']);
    expect(holdings(result)).toEqual([['ACME', '2', '250.00']]);
    expect(result.appendix8Part1[0]?.instrument.isin).toBe(ISIN2);
  });

  it('follows a Trading 212 reverse split from the old ISIN to the new one', async () => {
    const file = t212File(
      't212.csv',
      t212Trade('buy', '2026-01-05', ISIN1, 'ACME', 20, 10),
      t212Split('close', ISIN1, 20),
      t212Split('open', ISIN2, 2),
      t212Trade('sell', '2026-07-01', ISIN2, 'ACME', 1, 150),
    );
    // 20 shares for €200 become 2; 1 sold for €150 at a cost of €100.
    const result = ok(await run([file], same));
    expect(app5(result)).toEqual(['150.00', '100.00', '50.00', '0.00']);
    expect(holdings(result)).toEqual([['ACME', '1', '100.00']]);
  });

  it('reads the two rows of an Interactive Brokers reverse split as one split', async () => {
    const description = `"ACME(${ISIN1}) Split 1 for 10 (ACME, ACME CORP, ${ISIN2})"`;
    const half = (quantity: number) =>
      `Corporate Actions,Data,Stocks,EUR,2026-06-02,"2026-06-01, 20:25:00",${description},${quantity},0,0,0,`;
    const file = ibkr(
      ISIN2,
      [
        ['2026-01-06', 20, 10],
        ['2026-07-01', -1, 150],
      ],
      1,
      [half(-20), half(2)],
    );
    const prepared = prepare([file], 2026);
    expect(prepared.issues.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(prepared.events.filter((e) => e.type === 'SPLIT')).toHaveLength(1);
    const result = ok(await compute(prepared, { countries: US() }));
    expect(app5(result)).toEqual(['150.00', '100.00', '50.00', '0.00']);
    expect(holdings(result)).toEqual([['ACME', '1', '100.00']]);
  });
});

describe('one company under two tickers, joined by the user', () => {
  // Bought as OLDC, sold as NEWC.
  const files = [revolut(['2026-01-05', 'OLDC', 'BUY', 2, 100], ['2026-04-01', 'NEWC', 'SELL', 1, 150])];
  const pair: [string, string] = ['broker:revolut|OLDC', 'broker:revolut|NEWC'];
  const countries = { OLDC: 'US', NEWC: 'US' };

  it('is blocked first, and offers the two securities to join', async () => {
    const outcome = await run(files, { countries });
    expect(outcome.status).toBe('blocked');
    expect(outcome.status === 'blocked' ? outcome.issues.map((i) => i.code) : null).toEqual([
      'holding-negative',
    ]);
    expect(outcome.securities?.map((s) => s.key)).toEqual([pair[1], pair[0]]);
  });

  it('joined: one holding under the latest ticker, and the join can be undone', async () => {
    const outcome = await run(files, { countries, sameSecurity: [pair] });
    const result = ok(outcome);
    expect(app5(result)).toEqual(['150.00', '100.00', '50.00', '0.00']);
    expect(holdings(result)).toEqual([['NEWC', '1', '100.00']]);
    expect(outcome.securities?.map((s) => s.symbol)).toEqual(['NEWC']);
    expect(outcome.joins?.map(([a, b]) => [a.key, a.symbol, b.key, b.symbol])).toEqual([
      [pair[0], 'OLDC', pair[1], 'NEWC'],
    ]);
  });

  it('ignores a join of keys that no longer exist', async () => {
    const outcome = await run(files, { countries, sameSecurity: [['broker:etrade|ACME', pair[1]]] });
    expect(outcome.status).toBe('blocked');
    expect(outcome.joins).toBeUndefined();
  });

  it('stops when the joined securities have different countries in the files', async () => {
    const lot = manualLot({ label: 'NEWC', country: 'DE' });
    const outcome = await run(
      [revolut(['2026-01-05', 'OLDC', 'BUY', 2, 100]), pnl(['OLDC', ISIN1])],
      { sameSecurity: [[`isin:${ISIN1}`, 'broker:manual|NEWC']] },
      [lot],
    );
    expect(outcome.status === 'blocked' ? outcome.issues.map((i) => i.code) : null).toEqual([
      'country-conflict',
    ]);
  });
});

describe('a manual entry without ISIN', () => {
  const t212 = t212File(
    't212.csv',
    t212Trade('buy', '2026-02-02', ISIN1, 'ACME', 3, 200),
    t212Trade('sell', '2026-03-02', ISIN1, 'ACME', 1, 300),
  );

  it('joins the only security of its ticker without a question', async () => {
    const outcome = await run([t212], {}, [manualLot()]);
    expect(app5(ok(outcome))).toEqual(['300.00', '175.00', '125.00', '0.00']);
    expect(holdings(ok(outcome))).toEqual([['ACME', '3', '525.00']]);
    expect(outcome.securityQuestions).toBeUndefined();
  });

  it('is asked about when the ticker is two securities', async () => {
    const files = [t212, ibkr(ISIN2, [['2026-01-06', 1, 100]], 1)];
    const first = `ACME|isin:${ISIN1}`;
    expect(questions(await run(files, {}, [manualLot()]))).toHaveLength(1); // the manual entry waits
    const outcome = await run(files, { securities: { [first]: SEPARATE } }, [manualLot()]);
    expect(questions(outcome)[1]).toEqual({
      id: 'ACME|broker:manual|ACME',
      reason: 'no-isin',
      targets: [`isin:${ISIN2}`, `isin:${ISIN1}`],
      suggested: undefined,
    });
  });
});

describe('three parts of one ticker', () => {
  const files = [
    revolut(['2026-03-05', 'ACME', 'BUY', 1, 400]),
    t212File('t212.csv', t212Trade('buy', '2026-02-02', ISIN1, 'ACME', 3, 200)),
    ibkr(ISIN2, [['2026-01-06', 1, 100]], 1),
  ];
  const second = `ACME|isin:${ISIN1}`;
  const third = 'ACME|broker:revolut|ACME';

  it('asks about them one after another', async () => {
    expect(questions(await run(files)).map((q) => q.id)).toEqual([second]);
    expect(questions(await run(files, { securities: { [second]: `isin:${ISIN2}` } }))[1]).toEqual({
      id: third,
      reason: 'no-isin',
      targets: [`isin:${ISIN2}`],
      suggested: `isin:${ISIN2}`,
    });
    expect(questions(await run(files, { securities: { [second]: SEPARATE } }))[1]).toEqual({
      id: third,
      reason: 'no-isin',
      targets: [`isin:${ISIN2}`, `isin:${ISIN1}`],
      suggested: undefined,
    });
  });

  it('puts the file without ISIN with the security the user picks', async () => {
    const securities = { [second]: SEPARATE, [third]: `isin:${ISIN1}` };
    const countries = US(`ACME (${ISIN1})`, `ACME (${ISIN2})`);
    const result = ok(await run(files, { securities, countries }));
    expect(holdings(result)).toEqual([
      ['ACME (US0000000001)', '4', '1000.00'],
      ['ACME (US0000000002)', '1', '100.00'],
    ]);
  });

  it('keeps the answer shown when an earlier answer merges its target', async () => {
    // The third answered "the same as ISIN1" while ISIN1 is also the same as ISIN2: still one valid answer.
    const securities = { [second]: `isin:${ISIN2}`, [third]: `isin:${ISIN1}` };
    const outcome = await run(files, { securities });
    expect(holdings(ok(outcome))).toEqual([['ACME', '5', '1100.00']]);
    expect(outcome.securityQuestions?.[1]?.targets.map((t) => t.key)).toEqual([`isin:${ISIN1}`]);
  });
});

describe('two ISINs in one broker whose rows have none', () => {
  // The Revolut statement rows cannot say which of the two ISINs of the P&L they belong to.
  const files = [
    revolut(['2026-01-05', 'ACME', 'BUY', 2, 100], ['2026-04-01', 'ACME', 'SELL', 1, 150]),
    pnl(['ACME', ISIN1], ['ACME', ISIN2]),
  ];
  const id = `ACME|isin:${ISIN2}`;

  it('asks whether the two are one security', async () => {
    expect(questions(await run(files))).toEqual([
      { id, reason: 'other-isin', targets: [`isin:${ISIN1}`], suggested: undefined },
    ]);
  });

  it('calculates when they are', async () => {
    const result = ok(await run(files, { securities: { [id]: `isin:${ISIN1}` } }));
    expect(app5(result)).toEqual(['150.00', '100.00', '50.00', '0.00']);
    expect(holdings(result)).toEqual([['ACME', '1', '100.00']]);
  });

  it('blocks when they are not, and says what to do', async () => {
    const outcome = await run(files, { securities: { [id]: SEPARATE } });
    if (outcome.status !== 'blocked') throw new Error(`expected blocked, got ${outcome.status}`);
    expect(outcome.issues).toEqual([
      {
        severity: 'blocking',
        code: 'instrument-conflict',
        params: { symbol: 'ACME', isins: `${ISIN1}, ${ISIN2}`, broker: 'revolut' },
      },
    ]);
    expect(issueMessage(outcome.issues[0] as (typeof outcome.issues)[number], bg)).toContain(
      'във файловете на Revolut,',
    );
    expect(questions(outcome)).toHaveLength(1);
  });
});

describe('resolveSecurities', () => {
  const event = (broker: string, row: number, extra: Partial<BrokerEvent> = {}): BrokerEvent => ({
    id: `${broker}-${row}`,
    source: { broker, file: `${broker}.csv`, row },
    type: 'BUY',
    time: `2026-01-0${row}`,
    instrument: { symbol: 'ACME' },
    quantity: '1',
    gross: { amount: '1', currency: 'EUR' },
    ...extra,
  });

  it('leaves crypto, payers of interest and a lone file without ISIN as they are', () => {
    const events = [
      event('etrade', 1),
      event('binance', 2, { instrument: { symbol: 'CRYPTO:ACME', kind: 'crypto' } }),
      event('ibkr', 3, { type: 'INTEREST', instrument: { symbol: 'ACME', kind: 'other' } }),
    ];
    const resolved = resolveSecurities(events, [], { countries: {} });
    expect(resolved.events).toEqual(events);
    expect(resolved.events.every((e, i) => e === events[i])).toBe(true);
    expect(resolved.questions).toEqual([]);
  });

  it('does not describe shares with what another broker says about a ticker it never traded', () => {
    const instrument = { symbol: 'ACME', isin: ISIN1, country: 'US' };
    const resolved = resolveSecurities([event('etrade', 1)], [{ broker: 'revolut', instrument }], {
      countries: {},
    });
    expect(resolved.instruments).toEqual([]);
    expect(resolved.events[0]?.instrument).toEqual({ symbol: 'ACME' });
  });

  it('gives the same result whatever the order of the events, the instruments and the files', () => {
    const files = [
      revolut(['2026-01-05', 'ACME', 'BUY', 2, 100], ['2026-04-01', 'OLDC', 'BUY', 1, 150]),
      pnl(['OLDC', ISIN3]),
      t212File('t212.csv', t212Trade('buy', '2026-02-02', ISIN1, 'ACME', 3, 200)),
      ibkr(ISIN2, [['2026-01-06', 1, 100]], 1),
    ];
    const answers: UserAnswers = {
      countries: {},
      securities: { [`ACME|isin:${ISIN1}`]: SEPARATE, 'ACME|broker:revolut|ACME': `isin:${ISIN1}` },
      sameSecurity: [[`isin:${ISIN3}`, `isin:${ISIN2}`]],
    };
    const resolve = (events: BrokerEvent[], instruments: SourcedInstrument[]) => {
      const r = resolveSecurities(events, instruments, answers);
      return { ...r, events: [...r.events].sort((a, b) => (a.id < b.id ? -1 : 1)) };
    };
    const prepared = prepare(files, 2026, [manualLot()]);
    const expected = resolve(prepared.events, prepared.instruments);
    expect(expected.questions.length).toBeGreaterThan(2);

    expect(resolve([...prepared.events].reverse(), [...prepared.instruments].reverse())).toEqual(expected);
    const rotate = <T>(items: T[]): T[] => [...items.slice(3), ...items.slice(0, 3)];
    expect(resolve(rotate(prepared.events), rotate(prepared.instruments))).toEqual(expected);
    const reversed = prepare([...files].reverse(), 2026, [manualLot()]);
    expect(resolve(reversed.events, reversed.instruments)).toEqual(expected);
  });
});
