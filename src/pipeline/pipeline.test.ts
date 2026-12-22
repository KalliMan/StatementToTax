import { describe, expect, it } from 'vitest';
import ibkr2025Text from '../brokers/ibkr/fixtures/activity-2025.csv?raw';
import ibkr2026Text from '../brokers/ibkr/fixtures/activity-2026.csv?raw';
import statementText from '../brokers/revolut/fixtures/account-statement.csv?raw';
import pnlUsdText from '../brokers/revolut/fixtures/pnl-usd.csv?raw';
import {
  GL_2025_FILE,
  GL_2026_FILE,
  HISTORY_FILE,
  benefitHistoryBytes,
  gl2025Bytes,
  gl2026Bytes,
} from '../brokers/etrade/fixtures';
import type { ManualEntry } from '../brokers/manual';
import { Dec, fmt2 } from '../core/decimal';
import type { BrokerEvent } from '../core/events';
import { checkBrokerLimit, compute, detectFiles, enrich, instrumentsNeedingCountry, prepare } from './index';
import type { FileReport } from './index';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const statement = { name: 'account-statement.csv', bytes: encode(statementText) };
const pnl = { name: 'pnl-usd.csv', bytes: encode(pnlUsdText) };
const withoutDividend = statementText
  .split('\n')
  .filter((line) => !line.includes(',DIVIDEND,'))
  .join('\n');

describe('prepare', () => {
  it('recognises both Revolut files and finds no blocking issue', () => {
    const prepared = prepare([statement, pnl], 2026);
    expect(prepared.files).toEqual([
      {
        name: 'account-statement.csv',
        status: 'recognized',
        brokerId: 'revolut',
        kind: 'account-statement',
        rows: 10,
      },
      { name: 'pnl-usd.csv', status: 'recognized', brokerId: 'revolut', kind: 'pnl-statement', rows: 2 },
    ]);
    expect(prepared.issues.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(prepared.events).toHaveLength(8);
  });
});

const etradeFiles = [
  { name: HISTORY_FILE, bytes: benefitHistoryBytes() },
  { name: GL_2026_FILE, bytes: gl2026Bytes() },
  { name: GL_2025_FILE, bytes: gl2025Bytes() },
];

describe('E*Trade files through the pipeline', () => {
  it('recognises the three Excel files and finds no blocking issue', () => {
    const prepared = prepare(etradeFiles, 2026);
    expect(prepared.files).toEqual([
      { name: HISTORY_FILE, status: 'recognized', brokerId: 'etrade', kind: 'benefit-history', rows: 15 },
      { name: GL_2026_FILE, status: 'recognized', brokerId: 'etrade', kind: 'gains-losses', rows: 3 },
      { name: GL_2025_FILE, status: 'recognized', brokerId: 'etrade', kind: 'gains-losses', rows: 1 },
    ]);
    expect(prepared.issues.filter((i) => i.severity === 'blocking')).toEqual([]);
    expect(prepared.issues.map((i) => i.code)).toEqual(['etrade-other-shares']);
  });

  it('passes the issuer table on, so the missing country comes with a suggestion', async () => {
    const prepared = prepare(etradeFiles, 2026);
    const table = { source: 'SEC EDGAR', fetched: '2026-01-01', countries: { ACME: 'IE' }, known: {} };
    expect(await compute(prepared, { countries: {} }, undefined, table)).toEqual({
      status: 'needs-input',
      countryQuestions: [{ symbol: 'ACME', suggestion: { country: 'IE', source: 'sec' } }],
    });
  });

  it('asks for the country, then gives two sales in Appendix 5 and one holding of 35 in Appendix 8 Part I', async () => {
    const prepared = prepare(etradeFiles, 2026);
    expect(await compute(prepared, { countries: {} })).toEqual({
      status: 'needs-input',
      countryQuestions: [{ symbol: 'ACME' }],
    });

    const outcome = await compute(prepared, { countries: { ACME: 'US' } });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    const { result } = outcome;
    expect(result.sales.map((sale) => [sale.date, sale.quantity])).toEqual([
      ['2026-03-02', '4'],
      ['2026-05-04', '6'],
    ]);
    expect(result.appendix8Part1).toHaveLength(1);
    expect(result.appendix8Part1[0]).toMatchObject({
      instrument: { symbol: 'ACME', kind: 'share' },
      country: 'US',
      quantity: '35',
    });
    expect(result.openQuestionsUsed.map((q) => q.id)).toContain('employee-share-cost');
  });

  it('stops with the reader issue when the Gains & Losses file is missing', async () => {
    const outcome = await compute(prepare(etradeFiles.slice(0, 1), 2026), { countries: { ACME: 'US' } });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked')
      expect(outcome.issues.map((i) => i.code)).toContain('etrade-gl-missing');
  });

  it('does not take an .xlsx file for a Revolut file, and refuses a zip that is not a workbook', () => {
    const { reports } = detectFiles([
      { name: 'not-a-workbook.xlsx', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]) },
    ]);
    expect(reports).toEqual([{ name: 'not-a-workbook.xlsx', status: 'unrecognized' }]);
  });
});

describe('E*Trade with a history start date, a manual lot and a manual split', () => {
  const START = { etrade: '2025-01-01' };
  const lot: ManualEntry = {
    id: 'lot-1',
    kind: 'lot',
    label: 'ACME',
    country: 'US',
    instrumentKind: 'share',
    date: '2024-12-31',
    currency: 'USD',
    quantity: '40',
    totalCost: '4000',
  };
  const split: ManualEntry = {
    id: 'split-1',
    kind: 'split',
    label: 'acme',
    date: '2025-06-30',
    from: '1',
    to: '2',
  };

  async function run(entries: ManualEntry[]) {
    const prepared = prepare(etradeFiles, 2026, entries, START);
    const outcome = await compute(prepared, { countries: {} });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    return { prepared, result: outcome.result };
  }

  it('skips the old E*Trade rows with one warning, and reads nothing else differently', async () => {
    const { prepared } = await run([lot, split]);
    const warnings = prepared.issues.filter((i) => i.code === 'history-start-applied');
    // The two vests of 2024 and the 2024 row of shares outside the plans.
    expect(warnings).toMatchObject([
      { severity: 'warning', params: { broker: 'E*Trade', date: '2025-01-01', count: '3' } },
    ]);
    expect(prepared.issues.some((i) => i.code === 'etrade-other-shares')).toBe(false);
    expect(prepared.events.filter((e) => e.type === 'VEST')).toEqual([]);
  });

  it('holds 85 shares on 31 December, and the sales use the split-adjusted average cost', async () => {
    const { result } = await run([lot, split]);
    // 40 (manual lot) + 10 (ESPP purchase) = 50; the split 1 to 2 gives 100; the sales: 5 (2025), 4 and 6 (2026).
    expect(result.appendix8Part1).toHaveLength(1);
    expect(result.appendix8Part1[0]).toMatchObject({
      country: 'US',
      quantity: String((40 + 10) * 2 - 5 - 4 - 6),
    });
    expect(result.sales.map((sale) => [sale.date, sale.quantity, sale.cost.holdingQuantityBefore])).toEqual([
      ['2026-03-02', '4', '95'],
      ['2026-05-04', '6', '91'],
    ]);

    // The cost of both purchases in euro, from the lots of the holding: the average per share is this over 100.
    const totalCost = result.appendix8Part1[0]!.lots.reduce(
      (sum, l) => sum.plus(l.conversions.reduce((s, c) => s.plus(c.eur), new Dec(0))),
      new Dec(0),
    );
    const average = totalCost.div(100);
    expect(new Dec(result.sales[0]!.cost.averageEurPerShareBefore).equals(average)).toBe(true);
    expect(result.sales[0]!.cost.eur).toBe(fmt2(average.times(4)));
    expect(result.sales[1]!.cost.eur).toBe(fmt2(average.times(6)));
  });

  it('without the split the average is twice as high', async () => {
    const withSplit = (await run([lot, split])).result;
    const without = (await run([lot])).result;
    expect(without.sales.map((sale) => sale.cost.holdingQuantityBefore)).toEqual(['45', '41']);
    expect(
      new Dec(without.sales[0]!.cost.averageEurPerShareBefore).equals(
        new Dec(withSplit.sales[0]!.cost.averageEurPerShareBefore).times(2),
      ),
    ).toBe(true);
  });

  it('is blocked, with the holding message, when the old shares are not entered by hand', async () => {
    const outcome = await compute(prepare(etradeFiles, 2026, [], START), { countries: { ACME: 'US' } });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked') expect(outcome.issues.map((i) => i.code)).toContain('holding-negative');
  });

  it('is blocked by a split of a ticker that is not held on that day', async () => {
    const early = { ...split, date: '2024-06-01' };
    const outcome = await compute(prepare(etradeFiles, 2026, [lot, early], START), { countries: {} });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked') expect(outcome.issues.map((i) => i.code)).toContain('split-mismatch');
  });

  it('does not give the start date to a broker that does not support it', () => {
    const plain = prepare([statement, pnl], 2026);
    const withStart = prepare([statement, pnl], 2026, [], { revolut: '2026-01-01', etrade: '2025-01-01' });
    expect(withStart.events).toEqual(plain.events);
    expect(withStart.issues).toEqual(plain.issues);
  });
});

describe('compute', () => {
  it('calculates the hand-worked example from the real shipped rates', async () => {
    const outcome = await compute(prepare([statement, pnl], 2026), { countries: {} });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    const { result } = outcome;

    expect(result.appendix5.salePrice.value).toBe('213.91');
    expect(result.appendix5.acquisitionCost.value).toBe('171.73');
    expect(result.appendix5.profit.value).toBe('42.18');
    expect(result.appendix5.loss.value).toBe('0.00');

    expect(result.appendix8Part1.map((h) => h.instrument.symbol)).toEqual(['AAPL', 'MSFT']);
    const [aapl, msft] = result.appendix8Part1;
    expect(aapl).toMatchObject({
      country: 'US',
      quantity: '2',
      acquisitionDate: '2025-12-01',
      costOriginal: { amount: '200.00', currency: 'USD' },
      costEur: '171.73',
    });
    expect(msft).toMatchObject({
      country: 'US',
      quantity: '0.5',
      acquisitionDate: '2025-12-02',
      costOriginal: { amount: '200.00', currency: 'USD' },
      costEur: '172.21',
    });

    expect(result.appendix8Part3).toHaveLength(1);
    expect(result.appendix8Part3[0]).toMatchObject({
      instrument: { symbol: 'MSFT', isin: 'US5949181045' },
      gross: '0.38',
      foreignTax: '0.06',
      bgTax: '0.02',
      allowedCredit: '0.02',
      taxDue: '0.00',
    });
    expect(result.openQuestionsUsed.map((q) => q.id)).toContain('leva-cost-rounding');
  });

  it('asks for the countries that no file gives, then calculates with the answers', async () => {
    const prepared = prepare([{ name: 'account-statement.csv', bytes: encode(withoutDividend) }], 2026);
    // Only the note that this fixture starts with a transfer, not a top-up.
    expect(prepared.issues.map((i) => i.code)).toEqual(['revolut-statement-may-be-partial']);

    const first = await compute(prepared, { countries: {} });
    expect(first).toEqual({
      status: 'needs-input',
      countryQuestions: [{ symbol: 'AAPL' }, { symbol: 'MSFT' }],
      // Two securities, so the check step can offer to join them.
      securities: [
        { key: 'broker:revolut|AAPL', symbol: 'AAPL', brokers: ['revolut'] },
        { key: 'broker:revolut|MSFT', symbol: 'MSFT', brokers: ['revolut'] },
      ],
    });

    const second = await compute(prepared, { countries: { AAPL: 'US', MSFT: 'US' } });
    expect(second.status).toBe('ok');
  });

  it('keeps the country questions while they are answered, and lists none for a country a file gives', async () => {
    const prepared = prepare([{ name: 'account-statement.csv', bytes: encode(withoutDividend) }], 2026);
    const symbols = (outcome: Awaited<ReturnType<typeof compute>>) =>
      outcome.status === 'needs-input' || outcome.status === 'ok'
        ? outcome.countryQuestions.map((q) => q.symbol)
        : null;

    const none = await compute(prepared, { countries: {} });
    expect(none.status).toBe('needs-input');
    expect(symbols(none)).toEqual(['AAPL', 'MSFT']);

    const one = await compute(prepared, { countries: { AAPL: 'US' } });
    expect(one.status).toBe('needs-input');
    expect(symbols(one)).toEqual(['AAPL', 'MSFT']);

    const both = await compute(prepared, { countries: { AAPL: 'US', MSFT: 'IE' } });
    expect(both.status).toBe('ok');
    expect(symbols(both)).toEqual(['AAPL', 'MSFT']);

    // Changing an answer keeps the same questions.
    const changed = await compute(prepared, { countries: { AAPL: 'DE', MSFT: 'IE' } });
    expect(symbols(changed)).toEqual(['AAPL', 'MSFT']);
  });

  it('has no country questions when every country comes from the files', async () => {
    const prepared = prepare([statement, pnl], 2026);
    const outcome = await compute(prepared, { countries: {} });
    expect(outcome.status === 'ok' ? outcome.countryQuestions : null).toEqual([]);
  });

  it('ignores a country answer that is not two capital letters', async () => {
    const prepared = prepare([{ name: 'account-statement.csv', bytes: encode(withoutDividend) }], 2026);
    const outcome = await compute(prepared, { countries: { AAPL: 'usa', MSFT: 'US' } });
    expect(outcome.status).toBe('needs-input');
  });

  it('blocks when the reader found a blocking issue, and lists every issue', async () => {
    const outcome = await compute(prepare([statement], 2026), { countries: {} });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked')
      expect(outcome.issues.map((i) => i.code)).toEqual([
        'revolut-pnl-missing',
        'revolut-statement-may-be-partial',
      ]);
  });

  it('reports the open question about the derived Revolut dividend next to the engine ones', async () => {
    const eur = pnlUsdText.replace(
      '2026-01-12,MSFT,Microsoft Corp dividend,US5949181045,US,0.45,0.07 USD,0.38 USD,USD',
      '2026-01-12,MSFT,Microsoft Corp dividend,US5949181045,US,0.39,€0.06,€0.33,EUR',
    );
    const outcome = await compute(prepare([statement, { name: 'pnl-eur.csv', bytes: encode(eur) }], 2026), {
      countries: {},
    });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    const ids = outcome.result.openQuestionsUsed.map((q) => q.id);
    expect(ids).toContain('leva-cost-rounding');
    expect(ids).toContain('revolut-dividend-gross');
  });
});

describe('detectFiles', () => {
  it('reports the same file uploaded twice as a duplicate, with a warning', () => {
    const { reports, issues, detected } = detectFiles([statement, { ...statement, name: 'copy.csv' }]);
    expect(reports.map((r) => r.status)).toEqual(['recognized', 'duplicate']);
    expect(detected).toHaveLength(1);
    expect(issues).toEqual([
      {
        severity: 'warning',
        code: 'file-duplicate',
        source: { broker: '', file: 'copy.csv', row: 0 },
        params: { file: 'copy.csv' },
      },
    ]);
  });

  it('refuses a PDF', () => {
    const { reports, issues } = detectFiles([{ name: 'statement.pdf', bytes: encode('%PDF-1.7\nbinary') }]);
    expect(reports).toEqual([{ name: 'statement.pdf', status: 'pdf' }]);
    expect(issues).toMatchObject([
      { severity: 'blocking', code: 'file-is-pdf', params: { file: 'statement.pdf' } },
    ]);
  });

  it('refuses a text file no broker recognises', () => {
    const { reports, issues } = detectFiles([
      { name: 'notes.txt', bytes: encode('just some words\nnothing here') },
    ]);
    expect(reports).toEqual([{ name: 'notes.txt', status: 'unrecognized' }]);
    expect(issues).toMatchObject([{ severity: 'blocking', code: 'file-not-recognized' }]);
  });

  it('refuses bytes that are not UTF-8', () => {
    const { reports } = detectFiles([{ name: 'latin.csv', bytes: new Uint8Array([0x44, 0xe9, 0xff, 0xfe]) }]);
    expect(reports[0]?.status).toBe('unrecognized');
  });

  it('reads a file that starts with a byte order mark', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...encode(statementText)]);
    const { reports } = detectFiles([{ name: 'bom.csv', bytes }]);
    expect(reports[0]?.status).toBe('recognized');
  });
});

describe('checkBrokerLimit', () => {
  const reports: FileReport[] = [{ name: 'a.csv', status: 'recognized', brokerId: 'revolut', kind: 'x' }];

  it('blocks when more brokers than the limit are recognised', () => {
    expect(checkBrokerLimit(reports, 0)).toMatchObject([
      { severity: 'blocking', code: 'broker-limit', params: { limit: '0' } },
    ]);
  });

  it('does nothing without a limit or within it', () => {
    expect(checkBrokerLimit(reports, null)).toEqual([]);
    expect(checkBrokerLimit(reports, 1)).toEqual([]);
  });
});

describe('enrich', () => {
  const buy = (symbol: string, extra: Partial<BrokerEvent['instrument']> = {}): BrokerEvent => ({
    id: `e-${symbol}`,
    source: { broker: 'test', file: 't.csv', row: 1 },
    type: 'BUY',
    time: '2026-01-05',
    instrument: { symbol, ...extra },
    quantity: '1',
    gross: { amount: '1', currency: 'EUR' },
  });

  it('blocks when one symbol has two countries', () => {
    const { issues } = enrich(
      [],
      [
        { symbol: 'X', country: 'LU' },
        { symbol: 'x', country: 'IE' },
      ],
      { countries: {} },
    );
    expect(issues).toMatchObject([
      { severity: 'blocking', code: 'country-conflict', params: { symbol: 'X', countries: 'LU, IE' } },
    ]);
  });

  it('adds ISIN, name and country of a known symbol, case-insensitively', () => {
    const { events } = enrich(
      [buy('aapl')],
      [{ symbol: 'AAPL', isin: 'US0378331005', name: 'Apple', country: 'US' }],
      {
        countries: {},
      },
    );
    expect(events[0]?.instrument).toEqual({
      symbol: 'aapl',
      isin: 'US0378331005',
      name: 'Apple',
      country: 'US',
    });
  });

  it('lets a valid answer override a country from a file, and ignores an invalid one', () => {
    const instruments = [{ symbol: 'A', isin: 'US1', country: 'US' }];
    const withAnswer = enrich([buy('A')], instruments, { countries: { A: 'DE' } });
    expect(withAnswer.events[0]?.instrument?.country).toBe('DE');
    expect(withAnswer.issues).toEqual([]); // an answer is not a country conflict
    expect(enrich([buy('A')], instruments, { countries: { A: 'usa' } }).events[0]?.instrument?.country).toBe(
      'US',
    );
    expect(enrich([buy('A')], instruments, { countries: {} }).events[0]?.instrument?.country).toBe('US');
  });

  it('fills a missing country from the answers, by upper-case symbol', () => {
    const { events } = enrich([buy('a')], [], { countries: { A: 'DE' } });
    expect(events[0]?.instrument?.country).toBe('DE');
  });
});

describe('interest through the pipeline (Interactive Brokers fixtures)', () => {
  const files = [
    { name: 'a25.csv', bytes: encode(ibkr2025Text) },
    { name: 'a26.csv', bytes: encode(ibkr2026Text) },
  ];

  it('asks for the country of the payer because tax was withheld on the credit interest', async () => {
    const prepared = prepare(files, 2026);
    expect(prepared.issues.filter((i) => i.severity === 'blocking')).toEqual([]);
    const outcome = await compute(prepared, { countries: {} });
    expect(outcome.status).toBe('needs-input');
    if (outcome.status !== 'needs-input') return;
    expect(outcome.countryQuestions.map((q) => q.symbol)).toContain('INTERACTIVE BROKERS');
  });

  it('fills Appendix 6 and Appendix 9 Part II once the country is answered', async () => {
    const outcome = await compute(prepare(files, 2026), {
      countries: { 'INTERACTIVE BROKERS': 'IE', ACME: 'US', BETA: 'IE', GAMMA: 'US' },
    });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    const { appendix6, appendix9Part2, openQuestionsUsed } = outcome.result;
    expect(appendix6.items.map((i) => [i.source.row, i.kind])).toEqual([
      [36, 'broker-cash'],
      [37, 'securities-lending'],
    ]);
    expect(appendix6.items.every((i) => i.payer.name === 'Interactive Brokers')).toBe(true);
    expect(appendix9Part2).toHaveLength(1);
    expect(appendix9Part2[0]).toMatchObject({ country: 'IE', incomeCode: '603', methodCode: '1' });
    expect(appendix9Part2[0]?.items.map((i) => i.source.row)).toEqual([36]);
    expect(openQuestionsUsed.map((q) => q.id)).toEqual(
      expect.arrayContaining(['broker-interest-taxable', 'lending-interest-code', 'interest-credit-cap']),
    );
  });
});

describe('instrumentsNeedingCountry', () => {
  const event = (
    id: string,
    type: BrokerEvent['type'],
    time: string,
    rest: Partial<BrokerEvent>,
  ): BrokerEvent => ({
    id,
    source: { broker: 'test', file: 't.csv', row: Number(id.slice(1)) },
    type,
    time,
    ...rest,
  });
  const eur = { amount: '1', currency: 'EUR' };

  it('skips instruments sold out before the end of the year and instruments with a country', () => {
    const events = [
      event('e1', 'BUY', '2026-01-05', { instrument: { symbol: 'A' }, quantity: '2', gross: eur }),
      event('e2', 'SELL', '2026-02-05', { instrument: { symbol: 'A' }, quantity: '2', gross: eur }),
      event('e3', 'BUY', '2026-01-05', {
        instrument: { symbol: 'B', country: 'US' },
        quantity: '2',
        gross: eur,
      }),
      event('e4', 'BUY', '2026-01-05', {
        instrument: { symbol: 'C', isin: 'US3', name: 'C Inc' },
        quantity: '2',
        gross: eur,
      }),
    ];
    expect(instrumentsNeedingCountry(events, 2026)).toEqual([
      { symbol: 'C', isin: 'US3', name: 'C Inc', suggestion: { country: 'US', source: 'isin' } },
    ]);
  });

  it('suggests a country from the SEC table or the ISIN, and still lists the instrument', () => {
    const table = { source: 'SEC EDGAR', fetched: '2026-01-01', countries: { ACME: 'IE' }, known: {} };
    const events = [
      event('e1', 'BUY', '2026-01-05', {
        instrument: { symbol: 'ACME', isin: 'US0000000001' },
        quantity: '1',
        gross: eur,
      }),
      event('e2', 'BUY', '2026-01-05', {
        instrument: { symbol: 'BETA', isin: 'DE0000000002' },
        quantity: '1',
        gross: eur,
      }),
      event('e3', 'BUY', '2026-01-05', {
        instrument: { symbol: 'GAMA', isin: 'XS0000000003' },
        quantity: '1',
        gross: eur,
      }),
      event('e4', 'BUY', '2026-01-05', { instrument: { symbol: 'DELT' }, quantity: '1', gross: eur }),
    ];
    expect(instrumentsNeedingCountry(events, 2026, table)).toEqual([
      { symbol: 'ACME', isin: 'US0000000001', suggestion: { country: 'IE', source: 'sec' } },
      { symbol: 'BETA', isin: 'DE0000000002', suggestion: { country: 'DE', source: 'isin' } },
      { symbol: 'DELT' },
      { symbol: 'GAMA', isin: 'XS0000000003' },
    ]);
    // Without a table only the ISIN suggests.
    expect(instrumentsNeedingCountry(events, 2026)[0]).toEqual({
      symbol: 'ACME',
      isin: 'US0000000001',
      suggestion: { country: 'US', source: 'isin' },
    });
  });

  it('does not list an instrument whose country a file gives, whatever the table says', () => {
    const table = { source: 'SEC EDGAR', fetched: '2026-01-01', countries: { ACME: 'IE' }, known: {} };
    const events = [
      event('e1', 'BUY', '2026-01-05', {
        instrument: { symbol: 'ACME', country: 'US' },
        quantity: '1',
        gross: eur,
      }),
    ];
    expect(instrumentsNeedingCountry(events, 2026, table)).toEqual([]);
  });

  it('needs the country of a dividend payer even when nothing is held', () => {
    const events = [
      event('e1', 'DIVIDEND', '2026-03-05', { instrument: { symbol: 'D' }, gross: eur, taxWithheld: eur }),
    ];
    expect(instrumentsNeedingCountry(events, 2026)).toEqual([{ symbol: 'D' }]);
  });

  it('needs the country of an interest payer only when foreign tax was withheld in the tax year', () => {
    const payer = { symbol: 'BROKERX', name: 'Broker X', kind: 'other' as const };
    const interest = (id: string, time: string, tax: string): BrokerEvent =>
      event(id, 'INTEREST', time, {
        instrument: payer,
        gross: eur,
        taxWithheld: { amount: tax, currency: 'EUR' },
        interestKind: 'broker-cash',
      });
    expect(instrumentsNeedingCountry([interest('e1', '2026-03-05', '0')], 2026)).toEqual([]);
    expect(
      instrumentsNeedingCountry(
        [event('e1', 'INTEREST', '2026-03-05', { instrument: payer, gross: eur })],
        2026,
      ),
    ).toEqual([]);
    expect(instrumentsNeedingCountry([interest('e1', '2025-03-05', '0.2')], 2026)).toEqual([]);
    expect(instrumentsNeedingCountry([interest('e1', '2026-03-05', '0.2')], 2026)).toEqual([
      { symbol: 'BROKERX', name: 'Broker X' },
    ]);
    expect(
      instrumentsNeedingCountry(
        [interest('e1', '2026-03-05', '0.2')].map((e) => ({
          ...e,
          instrument: { ...payer, country: 'IE' },
        })),
        2026,
      ),
    ).toEqual([]);
  });

  it('applies a split ratio before the other events of the same day, so a sale of all new shares leaves none', () => {
    const events = [
      event('e1', 'BUY', '2026-01-05', { instrument: { symbol: 'S' }, quantity: '2', gross: eur }),
      event('e2', 'SELL', '2026-01-06', { instrument: { symbol: 'S' }, quantity: '6', gross: eur }),
      event('e3', 'SPLIT', '2026-01-06', { instrument: { symbol: 'S' }, splitRatio: { from: '1', to: '3' } }),
    ];
    expect(instrumentsNeedingCountry(events, 2026)).toEqual([]);
  });

  it('sets the quantity to quantityAfter at a split', () => {
    const events = [
      event('e1', 'BUY', '2026-01-05', { instrument: { symbol: 'S' }, quantity: '1', gross: eur }),
      event('e2', 'SPLIT', '2026-01-06', {
        instrument: { symbol: 'S' },
        quantityBefore: '1',
        quantityAfter: '2',
      }),
      event('e3', 'SELL', '2026-01-07', { instrument: { symbol: 'S' }, quantity: '2', gross: eur }),
    ];
    expect(instrumentsNeedingCountry(events, 2026)).toEqual([]);
  });
});

describe('manual entries', () => {
  const lot = (over: Partial<ManualEntry> = {}): ManualEntry =>
    ({
      id: 'lot-1',
      kind: 'lot',
      label: 'ACME',
      country: 'US',
      instrumentKind: 'share',
      date: '2026-01-05',
      currency: 'USD',
      quantity: '10',
      totalCost: '1000',
      ...over,
    }) as ManualEntry;
  const sale: ManualEntry = {
    id: 'sale-1',
    kind: 'sale',
    label: 'ACME',
    country: 'US',
    instrumentKind: 'share',
    date: '2026-01-12',
    currency: 'USD',
    quantity: '4',
    proceeds: '480',
  };

  it('adds the events and instruments of the entries without any file', () => {
    const prepared = prepare([], 2026, [lot(), sale]);
    expect(prepared.files).toEqual([]);
    expect(prepared.issues).toEqual([]);
    expect(prepared.events.map((e) => [e.id, e.type, e.source.row])).toEqual([
      ['manual:lot-1', 'BUY', 1],
      ['manual:sale-1', 'SELL', 2],
    ]);
    expect(prepared.instruments).toHaveLength(2);
  });

  it('calculates from manual entries alone, with the country known and no question asked', async () => {
    const outcome = await compute(prepare([], 2026, [lot(), sale]), { countries: {} });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    const { result } = outcome;
    expect(result.appendix5.salePrice.value).toBe('410.54');
    expect(result.appendix5.acquisitionCost.value).toBe('342.94');
    expect(result.appendix5.profit.value).toBe('67.60');
    expect(result.appendix8Part1).toHaveLength(1);
    expect(result.appendix8Part1[0]).toMatchObject({
      instrument: { symbol: 'ACME' },
      country: 'US',
      quantity: '6',
      costOriginal: { amount: '600.00', currency: 'USD' },
      costEur: '514.40',
    });
  });

  it('leaves a held contractual fund out of Appendix 8 Part I', async () => {
    const fund = lot({
      label: 'DSK1',
      country: 'LU',
      instrumentKind: 'fund',
      currency: 'EUR',
      date: '2025-03-14',
    });
    const outcome = await compute(prepare([], 2026, [fund]), { countries: {} });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    expect(outcome.result.appendix8Part1).toEqual([]);
  });

  it('still blocks a manual sale with no holding behind it', async () => {
    const outcome = await compute(prepare([], 2026, [sale]), { countries: {} });
    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked') expect(outcome.issues.map((i) => i.code)).toEqual(['holding-negative']);
  });

  it('works next to files and takes the ISIN from another entry of the same symbol', async () => {
    const prepared = prepare([statement, pnl], 2026, [
      lot({ label: 'XYZ', isin: 'US0000000002' }),
      { ...sale, label: 'xyz' },
    ]);
    const outcome = await compute(prepared, { countries: {} });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    expect(outcome.result.appendix8Part1.map((h) => h.instrument.symbol)).toEqual(['AAPL', 'MSFT', 'XYZ']);
  });
});

describe('Revolut, Trading 212 and Interactive Brokers files of the same ISIN', () => {
  const revolutText = [
    'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
    '2025-12-01T15:00:00.000Z,,CASH TOP-UP,,,USD 1000,USD,1.16',
    '2025-12-01T15:30:00.000Z,ACME,BUY - MARKET,2,USD 100.00,USD 200.00,USD,1.16',
  ].join('\n');
  const t212Text = [
    'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
    'Deposit,2026-01-02 09:00:00,,,,,,,500.00,USD,d1',
    'Market buy,2026-01-05 15:30:00,US0000000001,ACME,Acme Corp,1,130.00,USD,130.00,USD,EOF1',
    'Market sell,2026-03-02 15:30:00,US0000000001,ACME,Acme Corp,2,140.00,USD,280.00,USD,EOF2',
  ].join('\n');
  const ibkrText = [
    'Statement,Header,Field Name,Field Value',
    'Statement,Data,Period,"January 1, 2026 - December 31, 2026"',
    'Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,Proceeds,Comm/Fee,Code',
    'Trades,Data,Order,Stocks,USD,ACMD,"2026-01-06, 10:00:00",1,150,-150,0,O',
    'Open Positions,Header,DataDiscriminator,Asset Category,Currency,Symbol,Quantity',
    'Open Positions,Data,Summary,Stocks,USD,ACMD,1',
    'Financial Instrument Information,Header,Asset Category,Symbol,Description,Security ID,Type',
    'Financial Instrument Information,Data,Stocks,ACMD,ACME CORP,US0000000001,COMMON',
  ].join('\n');
  const files = [
    { name: 'revolut.csv', bytes: encode(revolutText) },
    { name: 't212.csv', bytes: encode(t212Text) },
    { name: 'ibkr.csv', bytes: encode(ibkrText) },
  ];

  it('recognises each file with its own broker', () => {
    const prepared = prepare(files, 2026);
    expect(prepared.files.map((f) => [f.name, f.brokerId, f.kind])).toEqual([
      ['revolut.csv', 'revolut', 'account-statement'],
      ['t212.csv', 'trading212', 'history'],
      ['ibkr.csv', 'ibkr', 'activity-statement'],
    ]);
    expect(prepared.issues.filter((i) => i.severity === 'blocking')).toEqual([]);
  });

  it('pools them into one weighted-average holding keyed by the ISIN', async () => {
    // The Revolut statement has no ISIN, so the user says that its ACME is the same share.
    const securities = { 'ACME|broker:revolut|ACME': 'isin:US0000000001' };
    const outcome = await compute(prepare(files, 2026), { countries: { ACME: 'US' }, securities });
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    const { result } = outcome;
    // 2 (Revolut) + 1 (Trading 212) + 1 (IBKR, another ticker, same ISIN) - 2 sold at Trading 212.
    expect(result.appendix8Part1).toHaveLength(1);
    expect(result.appendix8Part1[0]).toMatchObject({ country: 'US', quantity: '2' });
    expect(result.sales.map((sale) => [sale.date, sale.quantity, sale.cost.holdingQuantityBefore])).toEqual([
      ['2026-03-02', '2', '4'],
    ]);
  });
});
