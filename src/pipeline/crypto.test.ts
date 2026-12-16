import { describe, expect, it } from 'vitest';
import cryptoText from '../brokers/revolut/fixtures/crypto-statement.csv?raw';
import { buildSections, visibleSections } from '../features/results/resultSections';
import { buildDeclaration, table2Totals } from '../features/results/declaration/declarationLayout';
import { explainField } from '../features/results/explain';
import { compute, prepare } from './index';
import type { UserAnswers } from './index';

const file = { name: 'crypto-statement.csv', bytes: new TextEncoder().encode(cryptoText) };

async function run(answers: UserAnswers) {
  return compute(prepare([file], 2026), answers);
}

describe('crypto statement through the pipeline', () => {
  it('asks about the possible token rename and does not continue until it is answered', async () => {
    const outcome = await run({ countries: {} });
    expect(outcome.status).toBe('needs-input');
    if (outcome.status !== 'needs-input') return;
    expect(outcome.migrationQuestions).toHaveLength(1);
    expect(outcome.countryQuestions).toEqual([]); // crypto has no country
  });

  it('rename: no sale of the old token, its cost moves to the new one', async () => {
    const prepared = prepare([file], 2026);
    const id = prepared.migrationCandidates?.[0]?.id as string;
    const outcome = await compute(prepared, { countries: {}, migrations: { [id]: 'rename' } });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    const { result } = outcome;
    // The only sale is the BTC one: 0.4 of 1 BTC bought for 30 045 (fees included).
    expect(result.sales).toHaveLength(1);
    expect(result.appendix5Crypto.salePrice.value).toBe('17980.00');
    expect(result.appendix5Crypto.acquisitionCost.value).toBe('12018.00');
    expect(result.appendix5Crypto.profit.value).toBe('5962.00');
    expect(result.appendix5.salePrice.value).toBe('0.00');
    const coins = result.cryptoHoldings.map((h) => [h.coin, h.quantity, h.costEur]);
    expect(coins).toEqual([
      ['BTC', '0.5', '15022.50'],
      ['ETH', '0.01', '0.00'],
      ['POL', '100', '60.60'],
    ]);
    expect(result.cryptoTransfersOut.map((t) => [t.coin, t.quantity, t.costEur])).toEqual([
      ['BTC', '0.1', '3004.50'],
    ]);
    const uses = result.openQuestionsUsed.map((u) => `${u.id}:${u.option}`);
    expect(uses).toContain('crypto-token-migration:rename');
    expect(uses).toContain('crypto-rewards:zero-cost-taxed-on-sale');
    expect(uses).toContain('crypto-transfer-out:own-wallet-no-sale');
  });

  it('swap: the old token is sold at the row value (a taxable sale)', async () => {
    const prepared = prepare([file], 2026);
    const id = prepared.migrationCandidates?.[0]?.id as string;
    const outcome = await compute(prepared, { countries: {}, migrations: { [id]: 'swap' } });
    expect(outcome.status).toBe('ok');
    if (outcome.status !== 'ok') return;
    const { result } = outcome;
    expect(result.sales).toHaveLength(2);
    // MATIC cost 60.60 (value 60 + fee 0.60), sold for 60.00: a loss of 0.60.
    expect(result.appendix5Crypto.loss.value).toBe('0.60');
    expect(result.openQuestionsUsed.map((u) => `${u.id}:${u.option}`)).toContain(
      'crypto-token-migration:swap',
    );
  });

  it('puts code 5082 in row 2 of Appendix 5 and adds both rows in rows 4 to 7', async () => {
    const prepared = prepare([file], 2026);
    const id = prepared.migrationCandidates?.[0]?.id as string;
    const outcome = await compute(prepared, { countries: {}, migrations: { [id]: 'rename' } });
    if (outcome.status !== 'ok') throw new Error('not ok');
    const sections = visibleSections(outcome.result, buildSections(outcome.result));
    expect(sections.find((s) => s.id === 'app5')?.blocks.map((b) => b.id)).toEqual(['app5c']);
    const pages = buildDeclaration(outcome.result, sections);
    const table = pages[0]?.tables[0];
    const row1 = table?.rows.find((r) => r.id === 'row1');
    const row2 = table?.rows.find((r) => r.id === 'row2');
    expect(row1?.cells.slice(2).every((c) => c.kind === 'blank')).toBe(true);
    expect(row2?.cells.slice(2).map((c) => c.kind)).toEqual(['field', 'field', 'field', 'field']);
    const totals = table2Totals(outcome.result);
    expect(totals.row5.toFixed(2)).toBe('5962.00');
    expect(totals.row6.toFixed(2)).toBe('596.20');
  });

  it('explains the 5082 fields with coin names and file rows', async () => {
    const prepared = prepare([file], 2026);
    const id = prepared.migrationCandidates?.[0]?.id as string;
    const outcome = await compute(prepared, { countries: {}, migrations: { [id]: 'rename' } });
    if (outcome.status !== 'ok') throw new Error('not ok');
    const lines = explainField(outcome.result, 'app5c.acquisitionCost');
    expect(lines.map((l) => l.key)).toEqual(['saleCost', 'source']);
    expect(lines[0]?.params.symbol).toBe('BTC');
    expect(lines[1]?.params.row).toBe('6');
    expect(explainField(outcome.result, 'app5.salePrice').length).toBe(1); // only the count line: no share sales
  });
});
