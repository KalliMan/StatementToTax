import { describe, expect, it } from 'vitest';
import { bg } from '../../i18n/bg';
import { openQuestions } from './openQuestions';

describe('open questions registry', () => {
  it('has a default that is one of the options, and texts in the dictionary', () => {
    for (const q of openQuestions) {
      expect(q.options, q.id).toContain(q.defaultOption);
      const texts = (
        bg.openQuestions as Record<string, { title: string; explanation: string; defaultChoice: string }>
      )[q.id];
      expect(texts?.title, q.id).toBeTruthy();
      expect(texts?.explanation, q.id).toBeTruthy();
      expect(texts?.defaultChoice, q.id).toBeTruthy();
    }
    expect(Object.keys(bg.openQuestions).sort()).toEqual(openQuestions.map((q) => q.id).sort());
  });

  it('never writes bare BNB in Bulgarian: the bank is БНБ, the coin is "монета BNB"', () => {
    const all = JSON.stringify(bg);
    const bare = [...all.matchAll(/(.{0,12})BNB/g)].filter((m) => !/монета $/.test(m[1] ?? ''));
    expect(bare.map((m) => m[0])).toEqual([]);
  });

  it('has an issue text with the contract placeholders for every issue code', () => {
    const contract: Record<string, string[]> = {
      'unsupported-tax-year': ['year'],
      'unsupported-event-type': ['type'],
      'event-needs-review': ['reason'],
      'holding-negative': ['date', 'instrument', 'quantity'],
      'split-mismatch': ['actual', 'expected', 'instrument'],
      'split-conflict': ['date', 'instrument'],
      'split-counted-once': ['count', 'date', 'instrument'],
      'missing-rate': ['currency', 'date'],
      'rates-not-yet-loaded': ['currency', 'date', 'through'],
      'missing-field': ['field'],
      'missing-country': ['instrument'],
      'mixed-currency-holding': ['currencies', 'instrument'],
      'event-after-tax-year': ['date'],
      'file-is-pdf': ['file'],
      'file-not-recognized': ['file'],
      'file-duplicate': ['file'],
      'header-mismatch': ['file', 'missing', 'unexpected'],
      'unknown-row-type': ['type'],
      'invalid-value': ['column', 'value'],
      'revolut-multiple-statements': [],
      'revolut-pnl-missing': [],
      'revolut-statement-missing': ['file'],
      'revolut-dividend-unmatched': ['date', 'symbol'],
      'revolut-dividend-mismatch': ['date', 'pnlNet', 'statementNet', 'symbol'],
      'revolut-tax-correction': ['amount', 'symbol'],
      'revolut-statement-may-be-partial': ['date'],
      'crypto-transfer-in': ['coin', 'date', 'quantity'],
      'crypto-not-valued': ['coin', 'date', 'quantity'],
      'crypto-same-coin-trade': ['coin'],
      'binance-operation-not-supported': ['operation'],
      'binance-trade-ambiguous': ['time'],
      'binance-transfer-unbalanced': ['coin', 'time'],
      'binance-duplicate-rows': ['count'],
      'kucoin-file-not-supported': ['file'],
      'kucoin-time-zone-missing': ['column'],
      'kucoin-status': ['status'],
      'kucoin-duplicate-conflict': ['id'],
      'revolut-crypto-time-near-midnight': ['count', 'date', 'time'],
      'etrade-gl-collapsed': ['file'],
      'etrade-gl-missing': [],
      'etrade-benefit-history-missing': [],
      'etrade-multiple-benefit-histories': [],
      'etrade-sales-mismatch': ['gains', 'history', 'symbol'],
      'etrade-vest-price-missing': ['date', 'grant'],
      'etrade-other-shares': ['date', 'quantity', 'symbol'],
      'etrade-sheet-ignored': ['sheet'],
      'etrade-history-may-be-partial': ['date'],
      't212-unknown-column': ['column', 'file'],
      't212-dividend-not-supported': ['kind'],
      't212-mixed-fee-currencies': ['currencies'],
      't212-dividend-tax-currency': ['symbol'],
      't212-dividend-mismatch': ['gross', 'symbol', 'tax', 'total'],
      't212-split-unpaired': ['symbol'],
      't212-history-may-be-partial': ['date'],
      'ibkr-section-not-supported': ['section'],
      'ibkr-asset-not-supported': ['category'],
      'ibkr-trade-code': ['code'],
      'ibkr-dividend-not-supported': ['description'],
      'ibkr-dividend-negative': ['amount', 'symbol'],
      'ibkr-tax-unmatched': ['amount', 'date', 'symbol'],
      'ibkr-interest-tax-unmatched': ['amount', 'currency', 'date'],
      'ibkr-corporate-action': ['description'],
      'ibkr-positions-mismatch': ['expected', 'statement', 'symbol'],
      'ibkr-overlapping-statements': ['first', 'second'],
      'ibkr-statement-gap': ['from', 'to'],
      'ibkr-statement-ends-early': ['date'],
      'history-start-applied': ['broker', 'count', 'date'],
      'instrument-conflict': ['isins', 'symbol'],
      'country-conflict': ['countries', 'symbol'],
      'broker-limit': ['limit'],
    };
    const texts = bg.issues as Record<string, string>;
    expect(Object.keys(texts).sort()).toEqual(Object.keys(contract).sort());
    for (const [code, params] of Object.entries(contract)) {
      const found = [...(texts[code] ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();
      expect(found, code).toEqual(params);
    }
  });
});
