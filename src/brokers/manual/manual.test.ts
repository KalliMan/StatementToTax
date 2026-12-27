import { describe, expect, it } from 'vitest';
import { manualCurrencies, shippedCurrencies } from '../../rates/currencies';
import { entriesFromJson, entriesToJson } from './serialize';
import { manualToEvents } from './toEvents';
import type { ManualEntry } from './types';
import { validateManualEntry, type ManualDraft } from './validate';

const lotDraft: ManualDraft = {
  kind: 'lot',
  label: ' dsk1 ',
  country: 'LU',
  instrumentKind: 'fund',
  date: '2025-03-14',
  currency: 'EUR',
  quantity: '10',
  totalCost: '1234,50',
};

const dividendDraft: ManualDraft = {
  kind: 'dividend',
  label: 'ACME',
  country: 'US',
  instrumentKind: 'share',
  date: '2026-02-10',
  currency: 'USD',
  gross: '10',
  taxWithheld: '1,5',
};

function valid(draft: ManualDraft, id = 'id-1'): ManualEntry {
  const result = validateManualEntry(draft, 2026, id);
  if ('errors' in result) throw new Error(`expected a valid entry, got ${JSON.stringify(result.errors)}`);
  return result.entry;
}

function errorsOf(draft: ManualDraft): { field: string; key: string }[] {
  const result = validateManualEntry(draft, 2026, 'id-1');
  if ('entry' in result) throw new Error('expected errors');
  return result.errors;
}

describe('currencies', () => {
  it('lists euro, leva and the shipped series', () => {
    expect(shippedCurrencies).toHaveLength(15);
    expect(shippedCurrencies).toEqual([...shippedCurrencies].sort());
    expect(shippedCurrencies).toContain('USD');
    expect(manualCurrencies.slice(0, 2)).toEqual(['EUR', 'BGN']);
    expect(manualCurrencies).toHaveLength(17);
  });
});

describe('validateManualEntry', () => {
  it('accepts a valid lot, normalises the decimal comma and keeps the label as typed (trimmed)', () => {
    expect(valid(lotDraft)).toEqual({
      id: 'id-1',
      kind: 'lot',
      label: 'dsk1',
      country: 'LU',
      instrumentKind: 'fund',
      date: '2025-03-14',
      currency: 'EUR',
      quantity: '10',
      totalCost: '1234.50',
    });
  });

  it('keeps the optional name and ISIN when given, in upper case for the ISIN', () => {
    const entry = valid({ ...lotDraft, name: ' DSK Fund ', isin: 'lu0123456789' });
    expect(entry).toMatchObject({ name: 'DSK Fund', isin: 'LU0123456789' });
  });

  it('asks for a country from the list', () => {
    expect(errorsOf({ ...lotDraft, country: '' })).toEqual([{ field: 'country', key: 'unknownCountry' }]);
    expect(errorsOf({ ...lotDraft, country: 'XX' })).toEqual([{ field: 'country', key: 'unknownCountry' }]);
  });

  it('wants a label', () => {
    expect(errorsOf({ ...lotDraft, label: '  ' })).toEqual([{ field: 'label', key: 'required' }]);
  });

  it('wants quantities and amounts above zero', () => {
    expect(errorsOf({ ...lotDraft, quantity: '0' })).toEqual([{ field: 'quantity', key: 'mustBePositive' }]);
    expect(errorsOf({ ...lotDraft, totalCost: '-5' })).toEqual([
      { field: 'totalCost', key: 'mustBePositive' },
    ]);
    expect(errorsOf({ ...lotDraft, quantity: '' })).toEqual([{ field: 'quantity', key: 'required' }]);
  });

  it('refuses thousands separators and other text as numbers', () => {
    expect(errorsOf({ ...lotDraft, totalCost: '1.234,50' })).toEqual([
      { field: 'totalCost', key: 'invalidNumber' },
    ]);
    expect(errorsOf({ ...lotDraft, quantity: '1e3' })).toEqual([{ field: 'quantity', key: 'invalidNumber' }]);
  });

  it('refuses a date after the tax year and one that does not exist', () => {
    expect(errorsOf({ ...lotDraft, date: '2027-01-02' })).toEqual([{ field: 'date', key: 'afterTaxYear' }]);
    expect(errorsOf({ ...lotDraft, date: '2025-02-30' })).toEqual([{ field: 'date', key: 'invalidDate' }]);
    expect(errorsOf({ ...lotDraft, date: '' })).toEqual([{ field: 'date', key: 'required' }]);
    expect(valid({ ...lotDraft, date: '2026-12-31' }).date).toBe('2026-12-31');
  });

  it('checks the ISIN shape', () => {
    expect(errorsOf({ ...lotDraft, isin: 'US037833100' })).toEqual([{ field: 'isin', key: 'invalidIsin' }]);
    expect(valid({ ...lotDraft, isin: 'US0378331005' })).toMatchObject({ isin: 'US0378331005' });
  });

  it('checks the currency against the list', () => {
    expect(errorsOf({ ...lotDraft, currency: 'XYZ' })).toEqual([
      { field: 'currency', key: 'unknownCurrency' },
    ]);
    expect(errorsOf({ ...lotDraft, currency: '' })).toEqual([{ field: 'currency', key: 'unknownCurrency' }]);
    expect(valid({ ...lotDraft, currency: 'BGN' })).toMatchObject({ currency: 'BGN' });
  });

  it('accepts a sale and a dividend', () => {
    expect(valid({ ...lotDraft, kind: 'sale', proceeds: '480.5' })).toMatchObject({
      kind: 'sale',
      quantity: '10',
      proceeds: '480.5',
    });
    expect(valid(dividendDraft)).toMatchObject({ kind: 'dividend', gross: '10', taxWithheld: '1.5' });
  });

  it('refuses a tax above the gross dividend but allows zero', () => {
    expect(errorsOf({ ...dividendDraft, gross: '2', taxWithheld: '3' })).toEqual([
      { field: 'taxWithheld', key: 'taxAboveGross' },
    ]);
    expect(valid({ ...dividendDraft, taxWithheld: '0' })).toMatchObject({ taxWithheld: '0' });
    expect(errorsOf({ ...dividendDraft, taxWithheld: '' })).toEqual([
      { field: 'taxWithheld', key: 'required' },
    ]);
  });

  it('reports the errors in the order of the form fields', () => {
    const errors = errorsOf({
      kind: 'lot',
      label: '',
      country: '',
      date: '',
      currency: '',
      quantity: '',
      totalCost: '',
    });
    expect(errors.map((e) => e.field)).toEqual([
      'label',
      'country',
      'instrumentKind',
      'date',
      'currency',
      'quantity',
      'totalCost',
    ]);
  });
});

const splitDraft: ManualDraft = { kind: 'split', label: ' acme ', date: '2026-02-03', from: '1', to: '4' };

describe('manual split', () => {
  it('accepts a split with only a ticker, a date and the ratio, and ignores the other fields', () => {
    expect(valid({ ...splitDraft, country: 'XX', currency: 'XYZ', isin: 'bad' })).toEqual({
      id: 'id-1',
      kind: 'split',
      label: 'acme',
      date: '2026-02-03',
      from: '1',
      to: '4',
    });
  });

  it('accepts a decimal comma and a fractional ratio', () => {
    expect(valid({ ...splitDraft, from: '3', to: '2,5' })).toMatchObject({ from: '3', to: '2.5' });
  });

  it('checks the label, the date and the two numbers', () => {
    expect(errorsOf({ ...splitDraft, label: ' ' })).toEqual([{ field: 'label', key: 'required' }]);
    expect(errorsOf({ ...splitDraft, date: '2027-01-01' })).toEqual([{ field: 'date', key: 'afterTaxYear' }]);
    expect(errorsOf({ ...splitDraft, date: '2026-02-30' })).toEqual([{ field: 'date', key: 'invalidDate' }]);
    expect(errorsOf({ ...splitDraft, from: '0', to: 'x' })).toEqual([
      { field: 'from', key: 'mustBePositive' },
      { field: 'to', key: 'invalidNumber' },
    ]);
    expect(errorsOf({ ...splitDraft, from: '', to: '' })).toEqual([
      { field: 'from', key: 'required' },
      { field: 'to', key: 'required' },
    ]);
  });

  it('refuses a ratio of 1 to 1, however it is written', () => {
    expect(errorsOf({ ...splitDraft, from: '2', to: '2.0' })).toEqual([{ field: 'to', key: 'splitSame' }]);
  });

  it('becomes a SPLIT with the ratio, for the instrument without ISIN, and gives no instrument information', () => {
    const entry = valid(splitDraft);
    const { events, instruments } = manualToEvents([valid(lotDraft, 'x'), entry]);
    expect(events[1]).toEqual({
      id: 'manual:id-1',
      source: { broker: 'manual', file: '', row: 2 },
      type: 'SPLIT',
      time: '2026-02-03',
      instrument: { symbol: 'ACME' },
      splitRatio: { from: '1', to: '4' },
    });
    expect(instruments.map((i) => i.symbol)).toEqual(['DSK1']);
  });

  it('is saved and loaded again, in the same version of the file', () => {
    const text = entriesToJson([valid(splitDraft, 'a')]);
    expect(JSON.parse(text)).toMatchObject({ version: 1 });
    const loaded = entriesFromJson(text, 2026);
    if ('error' in loaded) throw new Error(loaded.error);
    expect(loaded.entries).toMatchObject([{ kind: 'split', label: 'acme', from: '1', to: '4' }]);
  });
});

describe('manualToEvents', () => {
  it('turns a lot into a BUY with the label as symbol and the entry position as row', () => {
    const { events, instruments } = manualToEvents([valid(lotDraft)]);
    expect(events).toEqual([
      {
        id: 'manual:id-1',
        source: { broker: 'manual', file: '', row: 1 },
        type: 'BUY',
        time: '2025-03-14',
        instrument: { symbol: 'DSK1', country: 'LU', kind: 'fund' },
        quantity: '10',
        gross: { amount: '1234.50', currency: 'EUR' },
      },
    ]);
    expect(instruments).toEqual([{ symbol: 'DSK1', country: 'LU', kind: 'fund' }]);
  });

  it('turns a sale into a SELL and a dividend into a DIVIDEND with the net amount', () => {
    const sale = valid({ ...lotDraft, kind: 'sale', proceeds: '480' }, 'id-2');
    const dividend = valid(dividendDraft, 'id-3');
    const { events } = manualToEvents([sale, dividend]);
    expect(events[0]).toMatchObject({
      id: 'manual:id-2',
      type: 'SELL',
      source: { row: 1 },
      gross: { amount: '480', currency: 'EUR' },
    });
    expect(events[1]).toMatchObject({
      id: 'manual:id-3',
      type: 'DIVIDEND',
      source: { row: 2 },
      gross: { amount: '10', currency: 'USD' },
      taxWithheld: { amount: '1.5', currency: 'USD' },
      net: { amount: '8.5', currency: 'USD' },
    });
  });

  it('carries the ISIN and the name to the instrument', () => {
    const { instruments } = manualToEvents([valid({ ...lotDraft, name: 'DSK Fund', isin: 'LU0123456789' })]);
    expect(instruments).toEqual([
      { symbol: 'DSK1', name: 'DSK Fund', isin: 'LU0123456789', country: 'LU', kind: 'fund' },
    ]);
  });
});

describe('entriesToJson / entriesFromJson', () => {
  const entries = [
    valid(lotDraft, 'a'),
    valid({ ...lotDraft, kind: 'sale', proceeds: '5' }, 'b'),
    valid(dividendDraft, 'c'),
  ];

  it('round-trips every value and generates new ids', () => {
    const text = entriesToJson(entries);
    expect(JSON.parse(text)).toMatchObject({ format: 'statementtotax-manual', version: 1 });
    expect(text).toContain('\n  "entries"'); // 2-space indent
    expect(text).not.toContain('"id"');

    const loaded = entriesFromJson(text, 2026);
    if ('error' in loaded) throw new Error(loaded.error);
    expect(loaded.entries.map(({ id: _id, ...rest }) => (void _id, rest))).toEqual(
      entries.map(({ id: _id, ...rest }) => (void _id, rest)),
    );
    const ids = loaded.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain('a');
  });

  it('rejects a file that is not ours', () => {
    expect(entriesFromJson('not json', 2026)).toEqual({ error: 'invalidFile' });
    expect(entriesFromJson('[]', 2026)).toEqual({ error: 'invalidFile' });
    expect(entriesFromJson(JSON.stringify({ format: 'other', version: 1, entries: [] }), 2026)).toEqual({
      error: 'invalidFile',
    });
  });

  it('rejects another version', () => {
    expect(
      entriesFromJson(JSON.stringify({ format: 'statementtotax-manual', version: 2, entries: [] }), 2026),
    ).toEqual({ error: 'unsupportedVersion' });
  });

  it('rejects the whole file when the second entry is invalid, naming it', () => {
    const file = JSON.parse(entriesToJson(entries));
    file.entries[1].proceeds = '0';
    expect(entriesFromJson(JSON.stringify(file), 2026)).toEqual({ error: 'invalidEntry', index: 2 });
  });

  it('rejects an entry with an unknown kind or a value that is not text', () => {
    const file = JSON.parse(entriesToJson(entries));
    file.entries[0].kind = 'gift';
    expect(entriesFromJson(JSON.stringify(file), 2026)).toEqual({ error: 'invalidEntry', index: 1 });
    const other = JSON.parse(entriesToJson(entries));
    other.entries[2].gross = 10;
    expect(entriesFromJson(JSON.stringify(other), 2026)).toEqual({ error: 'invalidEntry', index: 3 });
  });
});

describe('manual crypto entry', () => {
  const draft: ManualDraft = {
    kind: 'lot',
    label: 'btc',
    instrumentKind: 'crypto',
    country: '',
    isin: 'US0378331005',
    date: '2025-06-01',
    currency: 'EUR',
    quantity: '0.5',
    totalCost: '20000',
  };

  it('needs no country or ISIN and becomes a purchase of the shared coin instrument', () => {
    const result = validateManualEntry(draft, 2026, 'x');
    expect('entry' in result).toBe(true);
    if (!('entry' in result)) return;
    expect(result.entry).toMatchObject({ country: '', instrumentKind: 'crypto' });
    expect('isin' in result.entry).toBe(false);
    const { events, instruments } = manualToEvents([result.entry]);
    expect(events[0]?.instrument).toEqual({ symbol: 'CRYPTO:BTC', name: 'BTC', kind: 'crypto' });
    expect(instruments).toEqual([]);
  });

  it('refuses a crypto dividend', () => {
    const result = validateManualEntry(
      { ...draft, kind: 'dividend', gross: '1', taxWithheld: '0' },
      2026,
      'x',
    );
    expect('errors' in result && result.errors.map((e) => e.key)).toEqual(['cryptoNoDividend']);
  });
});

const payoutDraft: ManualDraft = {
  kind: 'payout',
  tool: 'stars',
  date: '2026-01-12',
  currency: 'USD',
  amount: '500,00',
  taxWithheld: '0',
};

describe('manual payout', () => {
  it('keeps only the tool, the day, the currency, the amount and no tax', () => {
    expect(valid({ ...payoutDraft, label: 'x', country: 'XX', isin: 'bad' })).toEqual({
      id: 'id-1',
      kind: 'payout',
      tool: 'stars',
      date: '2026-01-12',
      currency: 'USD',
      amount: '500.00',
      taxWithheld: '0',
    });
    expect(valid({ ...payoutDraft, taxWithheld: '0,00' })).toMatchObject({ taxWithheld: '0' });
  });

  it('refuses tax withheld, and needs the field', () => {
    expect(errorsOf({ ...payoutDraft, taxWithheld: '0,01' })).toEqual([
      { field: 'taxWithheld', key: 'payoutTaxNotSupported' },
    ]);
    expect(errorsOf({ ...payoutDraft, taxWithheld: '' })).toEqual([
      { field: 'taxWithheld', key: 'required' },
    ]);
    expect(errorsOf({ ...payoutDraft, taxWithheld: '-1' })).toEqual([
      { field: 'taxWithheld', key: 'invalidNumber' },
    ]);
  });

  it('refuses a day outside the tax year', () => {
    expect(errorsOf({ ...payoutDraft, date: '2025-12-31' })).toEqual([
      { field: 'date', key: 'beforeTaxYear' },
    ]);
    expect(errorsOf({ ...payoutDraft, date: '2027-01-01' })).toEqual([
      { field: 'date', key: 'afterTaxYear' },
    ]);
    expect(errorsOf({ ...payoutDraft, date: '2026-02-30' })).toEqual([{ field: 'date', key: 'invalidDate' }]);
    expect(valid({ ...payoutDraft, date: '2026-01-01' })).toMatchObject({ date: '2026-01-01' });
    expect(valid({ ...payoutDraft, date: '2026-12-31' })).toMatchObject({ date: '2026-12-31' });
  });

  it('asks for a tool and reports the errors in the order of the form fields', () => {
    expect(errorsOf({ ...payoutDraft, tool: 'ads' })).toEqual([{ field: 'tool', key: 'required' }]);
    const all = errorsOf({ kind: 'payout', tool: '', date: '', currency: '', amount: '0', taxWithheld: '' });
    expect(all.map((e) => e.field)).toEqual(['tool', 'date', 'currency', 'amount', 'taxWithheld']);
  });

  it('becomes a PAYOUT from Meta without an instrument', () => {
    const { events, instruments } = manualToEvents([valid(payoutDraft)]);
    expect(events).toEqual([
      {
        id: 'manual:id-1',
        source: { broker: 'manual', file: '', row: 1 },
        type: 'PAYOUT',
        time: '2026-01-12',
        gross: { amount: '500.00', currency: 'USD' },
        payout: { payer: 'Meta', tool: 'stars' },
      },
    ]);
    expect(instruments).toEqual([]);
  });

  it('is saved and loaded again, in the same version of the file', () => {
    const saved = valid(payoutDraft, 'a');
    const text = entriesToJson([saved]);
    expect(JSON.parse(text)).toMatchObject({ version: 1 });
    const loaded = entriesFromJson(text, 2026);
    if ('error' in loaded) throw new Error(loaded.error);
    expect(loaded.entries).toEqual([{ ...saved, id: expect.any(String) }]);
  });

  it('rejects a saved payout with tax withheld', () => {
    const file = JSON.parse(entriesToJson([valid(payoutDraft)]));
    file.entries[0].taxWithheld = '1';
    expect(entriesFromJson(JSON.stringify(file), 2026)).toEqual({ error: 'invalidEntry', index: 1 });
  });

  it('still loads a file saved before payouts existed', () => {
    const text = JSON.stringify({
      format: 'statementtotax-manual',
      version: 1,
      entries: [{ kind: 'split', label: 'ACME', date: '2026-02-03', from: '1', to: '4' }],
    });
    const loaded = entriesFromJson(text, 2026);
    expect('entries' in loaded && loaded.entries).toMatchObject([{ kind: 'split', label: 'ACME' }]);
  });
});
