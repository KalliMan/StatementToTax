import { describe, expect, it } from 'vitest';
import { dec } from '../../core/decimal';
import { compute, prepare } from '../../pipeline';
import { exampleFiles } from './exampleFiles';

async function run() {
  const prepared = prepare(
    exampleFiles().map((f) => ({ name: f.name, bytes: f.bytes })),
    2026,
  );
  return { prepared, outcome: await compute(prepared, { countries: {} }) };
}

describe('the made-up example', () => {
  it('has two recognised files and runs to a result without asking for anything', async () => {
    const { prepared, outcome } = await run();
    expect(prepared.files.map((f) => f.status)).toEqual(['recognized', 'recognized']);
    expect(outcome.status).toBe('ok');
  });

  it('has two sales, four holdings and two dividends', async () => {
    const { outcome } = await run();
    if (outcome.status !== 'ok') throw new Error(`expected ok, got ${outcome.status}`);
    const { result } = outcome;
    expect(result.sales).toHaveLength(2);
    expect(dec(result.appendix5.profit.value).greaterThan(0)).toBe(true);
    expect(dec(result.appendix5.loss.value).greaterThan(0)).toBe(true);
    expect(result.appendix8Part1.map((h) => [h.instrument.symbol, h.quantity])).toEqual([
      ['AAPL', '6'],
      ['KO', '15'],
      ['MSFT', '4'],
      ['UL', '25'],
    ]);
    expect(result.appendix8Part3.map((d) => [d.instrument.symbol, d.country])).toEqual([
      ['MSFT', 'US'],
      ['UL', 'GB'],
    ]);
    const [msft, ul] = result.appendix8Part3;
    expect(dec(msft!.taxDue).isZero()).toBe(true); // the tax withheld abroad covers the 5%
    expect(dec(ul!.taxDue).greaterThan(0)).toBe(true); // nothing was withheld, so the 5% is due
  });
});
