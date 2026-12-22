// Several brokers in one run. All data is made up. The hand-worked scenario is in euro only, so no exchange rate is
// involved: an amount from before 2026 goes to leva and back by the fixed 1.95583, which gives the same euro amount.
import { describe, expect, it } from 'vitest';
import cryptoText from '../brokers/revolut/fixtures/crypto-statement.csv?raw';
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
import type { CalcResult } from '../tax/bg/results';

type OkResult = Extract<CalcResult, { status: 'ok' }>;
import { ibkrCsv, lot, t212Csv } from '../test/multiBrokerFiles';
import { compute, prepare } from './index';
import type { InputFile } from './index';

const text = (name: string, content: string): InputFile => ({
  name,
  bytes: new TextEncoder().encode(content),
});

const trading212 = text('t212.csv', t212Csv);
const ibkr = text('ibkr.csv', ibkrCsv);

async function calculate(files: InputFile[], manual: ManualEntry[] = []): Promise<OkResult> {
  const outcome = await compute(prepare(files, 2026, manual), { countries: { ACME: 'US' } });
  if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
  return outcome.result;
}

const app5 = (r: OkResult) => ({
  salePrice: r.appendix5.salePrice.value,
  cost: r.appendix5.acquisitionCost.value,
  profit: r.appendix5.profit.value,
  loss: r.appendix5.loss.value,
});

describe('one share held at Trading 212, Interactive Brokers and typed in by hand', () => {
  it('uses one weighted average across all three', async () => {
    const result = await calculate([trading212, ibkr], [lot]);

    // 10 for €1000 + 20 for €5000 + 10 for €2000 = 40 shares for €8000, so €200 each.
    // May: 15 sold for €4500, cost €3000, gain €1500. June: 5 sold for €750, cost €1000, loss €250.
    expect(app5(result)).toEqual({
      salePrice: '5250.00',
      cost: '4000.00',
      profit: '1500.00',
      loss: '250.00',
    });
    expect(result.sales.map((s) => [s.source.broker, s.quantity, s.cost.holdingQuantityBefore])).toEqual([
      ['trading212', '15', '40'],
      ['ibkr', '5', '25'],
    ]);
  });

  it('keeps one Appendix 8 holding whose lots name all three sources', async () => {
    const result = await calculate([trading212, ibkr], [lot]);

    expect(result.appendix8Part1).toHaveLength(1);
    const [holding] = result.appendix8Part1;
    expect(holding).toMatchObject({ country: 'US', quantity: '20', costEur: '4000.00' });
    expect(new Set(holding!.lots.map((l) => l.source.broker))).toEqual(
      new Set(['trading212', 'ibkr', 'manual']),
    );
  });

  it('does not depend on the order the files were added in', async () => {
    const a = await calculate([trading212, ibkr], [lot]);
    const b = await calculate([ibkr, trading212], [lot]);

    expect(b.appendix5).toEqual(a.appendix5);
    expect(b.appendix8Part1).toEqual(a.appendix8Part1);
  });

  it('puts the dividends of one share from two brokers on one Appendix 8 Part III row', async () => {
    // Trading 212: €8.50 received, €1.50 withheld, so €10 gross. IBKR: €20 gross, €2 withheld.
    const t212Dividend =
      'Dividend (Ordinary),2026-03-12 10:00:00,US0000000001,ACME,Acme Corp,10,1.00,EUR,1.00,,,8.50,EUR,1.50,EUR,,,,';
    const ibkrDividends = [
      'Dividends,Header,Currency,Date,Description,Amount',
      'Dividends,Data,EUR,2026-04-15,ACME(US0000000001) Cash Dividend EUR 2.00 per Share (Ordinary Dividend),20',
      'Withholding Tax,Header,Currency,Date,Description,Amount,Code',
      'Withholding Tax,Data,EUR,2026-04-15,ACME(US0000000001) Cash Dividend EUR 2.00 per Share - US Tax,-2,',
    ];
    const append = (input: InputFile, lines: string[]) =>
      text(input.name, [new TextDecoder().decode(input.bytes), ...lines].join('\n'));

    const result = await calculate([append(trading212, [t212Dividend]), append(ibkr, ibkrDividends)], [lot]);

    // Bulgarian tax 5% of €30 = €1.50; the €3.50 withheld abroad covers all of it.
    expect(result.appendix8Part3).toHaveLength(1);
    expect(result.appendix8Part3[0]).toMatchObject({
      gross: '30.00',
      foreignTax: '3.50',
      bgTax: '1.50',
      allowedCredit: '1.50',
      taxDue: '0.00',
    });
  });

  it('stops when the sale needs shares from a file that was not loaded', async () => {
    const outcome = await compute(prepare([trading212], 2026), { countries: { ACME: 'US' } });

    expect(outcome.status).toBe('blocked');
    if (outcome.status === 'blocked') {
      expect(outcome.issues.map((i) => i.code)).toContain('holding-negative');
    }
  });
});

describe('Revolut and E*Trade, which share no ticker', () => {
  const revolut = [text('account-statement.csv', statementText), text('pnl-usd.csv', pnlUsdText)];
  const etrade: InputFile[] = [
    { name: HISTORY_FILE, bytes: benefitHistoryBytes() },
    { name: GL_2026_FILE, bytes: gl2026Bytes() },
    { name: GL_2025_FILE, bytes: gl2025Bytes() },
  ];
  const answers = { countries: { ACME: 'US' } };

  async function ok(files: InputFile[]): Promise<OkResult> {
    const outcome = await compute(prepare(files, 2026), answers);
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
    return outcome.result;
  }

  it('gives the sum of the two brokers calculated on their own', async () => {
    const both = await ok([...revolut, ...etrade]);
    const one = await ok(revolut);
    const other = await ok(etrade);

    const cents = (value: string) => Math.round(Number(value) * 100);
    for (const field of ['salePrice', 'acquisitionCost', 'profit', 'loss'] as const) {
      expect(cents(both.appendix5[field].value)).toBe(
        cents(one.appendix5[field].value) + cents(other.appendix5[field].value),
      );
    }
    expect(both.sales).toHaveLength(one.sales.length + other.sales.length);
    expect(both.appendix8Part1.map((h) => h.instrument.symbol).sort()).toEqual(
      [...one.appendix8Part1, ...other.appendix8Part1].map((h) => h.instrument.symbol).sort(),
    );
    expect(both.appendix8Part3).toEqual([...one.appendix8Part3, ...other.appendix8Part3]);
  });
});

describe('Revolut shares and Revolut crypto together', () => {
  it('keeps shares under code 508 and crypto under code 5082, as when calculated on their own', async () => {
    const shares = [text('account-statement.csv', statementText), text('pnl-usd.csv', pnlUsdText)];
    const crypto = text('crypto.csv', cryptoText);

    const run = async (files: InputFile[]) => {
      const prepared = prepare(files, 2026);
      const migrations = Object.fromEntries(
        (prepared.migrationCandidates ?? []).map((c) => [c.id, 'rename' as const]),
      );
      const outcome = await compute(prepared, { countries: {}, migrations });
      if (outcome.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(outcome)}`);
      return outcome.result;
    };
    const both = await run([...shares, crypto]);

    expect(both.appendix5).toEqual((await run(shares)).appendix5);
    expect(both.appendix5Crypto).toEqual((await run([crypto])).appendix5Crypto);
    expect(Number(both.appendix5Crypto.salePrice.value)).toBeGreaterThan(0);
  });
});
