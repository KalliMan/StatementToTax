import { afterEach, describe, expect, it } from 'vitest';
import type { ManualLot } from '../../brokers/manual';
import { config } from '../../config';
import type { ComputeOutcome, PreparedInput } from '../../pipeline';
import type { UploadedFile, WizardAction } from './WizardActionTypes';
import { canAdvance, initialWizardState, wizardReducer, type WizardState } from './WizardReducer';

const file = (id: string): UploadedFile => ({ id, name: `${id}.csv`, bytes: new Uint8Array([1]) });

function run(state: WizardState, ...actions: WizardAction[]): WizardState {
  return actions.reduce(wizardReducer, state);
}

const prepared = (overrides: Partial<PreparedInput> = {}): PreparedInput => ({
  taxYear: 2026,
  files: [{ name: 'a.csv', status: 'recognized', brokerId: 'revolut', kind: 'account-statement', rows: 1 }],
  events: [],
  instruments: [],
  issues: [],
  openQuestionUses: [],
  ...overrides,
});

const entry = (id: string): ManualLot => ({
  id,
  kind: 'lot',
  label: 'ACME',
  country: 'US',
  instrumentKind: 'share',
  date: '2026-01-05',
  currency: 'USD',
  quantity: '10',
  totalCost: '1000',
});

const blocked: ComputeOutcome = { status: 'blocked', issues: [] };

describe('wizardReducer: steps', () => {
  afterEach(() => {
    config.freeTierBrokerLimit = null;
  });

  it('moves forward one step at a time and raises the furthest step reached', () => {
    const at2 = run(initialWizardState, { type: 'GO_TO_STEP', step: 2 });
    expect(at2).toMatchObject({ step: 2, maxReachedStep: 2 });
    // step 4 is two steps ahead of the furthest step reached: refused
    expect(wizardReducer(at2, { type: 'GO_TO_STEP', step: 4 })).toBe(at2);
  });

  it('refuses to jump from the start to the third step', () => {
    expect(wizardReducer(initialWizardState, { type: 'GO_TO_STEP', step: 3 })).toBe(initialWizardState);
  });

  it('can go back and forward again without losing the furthest step', () => {
    const state = run(
      initialWizardState,
      { type: 'GO_TO_STEP', step: 2 },
      { type: 'GO_TO_STEP', step: 3 },
      { type: 'GO_TO_STEP', step: 1 },
    );
    expect(state).toMatchObject({ step: 1, maxReachedStep: 3 });
    expect(wizardReducer(state, { type: 'GO_TO_STEP', step: 3 }).step).toBe(3);
  });

  it('toggles a broker on and off', () => {
    const on = wizardReducer(initialWizardState, { type: 'TOGGLE_BROKER', brokerId: 'revolut' });
    expect(on.brokers).toEqual(['revolut']);
    expect(wizardReducer(on, { type: 'TOGGLE_BROKER', brokerId: 'revolut' }).brokers).toEqual([]);
  });

  it('does not count manual entry toward the free-tier limit', () => {
    config.freeTierBrokerLimit = 1;
    const state = run(
      initialWizardState,
      { type: 'TOGGLE_BROKER', brokerId: 'manual' },
      { type: 'TOGGLE_BROKER', brokerId: 'revolut' },
    );
    expect(state.brokers).toEqual(['manual', 'revolut']);
    expect(wizardReducer(state, { type: 'TOGGLE_BROKER', brokerId: 'etrade' })).toBe(state);
  });

  it('ignores a broker beyond the free-tier limit but still lets one be removed', () => {
    config.freeTierBrokerLimit = 1;
    const one = wizardReducer(initialWizardState, { type: 'TOGGLE_BROKER', brokerId: 'revolut' });
    const still = wizardReducer(one, { type: 'TOGGLE_BROKER', brokerId: 'etrade' });
    expect(still.brokers).toEqual(['revolut']);
    expect(wizardReducer(still, { type: 'TOGGLE_BROKER', brokerId: 'revolut' }).brokers).toEqual([]);
  });
});

describe('wizardReducer: stale results', () => {
  const withResults: WizardState = {
    ...initialWizardState,
    step: 3,
    maxReachedStep: 4,
    files: [file('a')],
    outcome: blocked,
    entered: { 'app5.salePrice': true },
    selectedFieldId: 'app5.salePrice',
  };

  it('clears the results and caps the furthest step when files are added', () => {
    const state = wizardReducer(withResults, { type: 'ADD_FILES', files: [file('b')] });
    expect(state.files.map((f) => f.id)).toEqual(['a', 'b']);
    expect(state).toMatchObject({ outcome: null, entered: {}, selectedFieldId: null, maxReachedStep: 3 });
  });

  it('clears the results when a file is removed', () => {
    const state = wizardReducer(withResults, { type: 'REMOVE_FILE', id: 'a' });
    expect(state.files).toEqual([]);
    expect(state).toMatchObject({ outcome: null, entered: {}, selectedFieldId: null, maxReachedStep: 3 });
  });

  it('clears the results when a country is answered, and stores the symbol in upper case', () => {
    const state = wizardReducer(withResults, { type: 'SET_COUNTRY', symbol: 'aapl', country: 'US' });
    expect(state.answers.countries).toEqual({ AAPL: 'US' });
    expect(state).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });
  });

  it('keeps one kind of income per tool, lets it be changed and clears the results', () => {
    const state = run(
      withResults,
      { type: 'SET_PAYOUT_KIND', tool: 'stars', kind: 'ads' },
      { type: 'SET_PAYOUT_KIND', tool: 'other', kind: 'business' },
      { type: 'SET_PAYOUT_KIND', tool: 'stars', kind: 'copyright' },
    );
    expect(state.answers.payoutKinds).toEqual({ stars: 'copyright', other: 'business' });
    expect(state).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });
    expect(wizardReducer(state, { type: 'CLEAR_ANSWERS' }).answers).toEqual({ countries: {} });
  });

  it('merges the security answers and clears the results', () => {
    const first = wizardReducer(withResults, { type: 'SET_SECURITIES', answers: { 'ACME|a': 'separate' } });
    expect(first).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });
    const second = wizardReducer(first, { type: 'SET_SECURITIES', answers: { 'BETA|b': 'isin:US1' } });
    expect(second.answers.securities).toEqual({ 'ACME|a': 'separate', 'BETA|b': 'isin:US1' });
  });

  it('joins two securities once, undoes it in either order, and clears the results', () => {
    const pair: [string, string] = ['isin:US1', 'broker:revolut|ACME'];
    const joined = run(
      withResults,
      { type: 'JOIN_SECURITIES', pair },
      { type: 'JOIN_SECURITIES', pair: ['broker:revolut|ACME', 'isin:US1'] },
    );
    expect(joined.answers.sameSecurity).toHaveLength(1);
    expect(joined).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });
    const undone = wizardReducer(joined, { type: 'UNJOIN_SECURITIES', pair });
    expect(undone.answers.sameSecurity).toEqual([]);
  });

  it('removes an answer when the empty choice is picked', () => {
    const answered = wizardReducer(withResults, { type: 'SET_COUNTRY', symbol: 'AAPL', country: 'US' });
    expect(wizardReducer(answered, { type: 'SET_COUNTRY', symbol: 'AAPL', country: '' }).answers).toEqual({
      countries: {},
    });
  });

  it('stores a history start per broker and clears the results; null removes it', () => {
    const set = wizardReducer(withResults, {
      type: 'SET_HISTORY_START',
      brokerId: 'etrade',
      date: '2024-01-15',
    });
    expect(set.historyStart).toEqual({ etrade: '2024-01-15' });
    expect(set).toMatchObject({ outcome: null, entered: {}, selectedFieldId: null, maxReachedStep: 3 });
    const other = wizardReducer(set, { type: 'SET_HISTORY_START', brokerId: 'other', date: '2023-05-01' });
    expect(other.historyStart).toEqual({ etrade: '2024-01-15', other: '2023-05-01' });
    expect(
      wizardReducer(other, { type: 'SET_HISTORY_START', brokerId: 'etrade', date: null }).historyStart,
    ).toEqual({
      other: '2023-05-01',
    });
  });

  it('forgets the history start on reset and when the example is loaded', () => {
    const set = wizardReducer(initialWizardState, {
      type: 'SET_HISTORY_START',
      brokerId: 'etrade',
      date: '2024-01-15',
    });
    expect(wizardReducer(set, { type: 'RESET' }).historyStart).toEqual({});
    expect(wizardReducer(set, { type: 'LOAD_EXAMPLE', files: [] }).historyStart).toEqual({});
  });

  it('clears the results when a manual entry is added, updated, removed or loaded', () => {
    const added = wizardReducer(withResults, { type: 'ADD_MANUAL_ENTRY', entry: entry('m1') });
    expect(added.manualEntries.map((e) => e.id)).toEqual(['m1']);
    expect(added).toMatchObject({ outcome: null, entered: {}, selectedFieldId: null, maxReachedStep: 3 });

    const again = { ...withResults, manualEntries: added.manualEntries };
    const updated = wizardReducer(again, {
      type: 'UPDATE_MANUAL_ENTRY',
      entry: { ...entry('m1'), label: 'NEW' },
    });
    expect(updated.manualEntries).toEqual([{ ...entry('m1'), label: 'NEW' }]);
    expect(updated).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });

    const removed = wizardReducer(again, { type: 'REMOVE_MANUAL_ENTRY', id: 'm1' });
    expect(removed.manualEntries).toEqual([]);
    expect(removed).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });

    const loaded = wizardReducer(withResults, {
      type: 'SET_MANUAL_ENTRIES',
      entries: [entry('a'), entry('b')],
    });
    expect(loaded.manualEntries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(loaded).toMatchObject({ outcome: null, entered: {}, maxReachedStep: 3 });
  });

  it('keeps the order of the entries when one is updated, and ignores an unknown id', () => {
    const state: WizardState = { ...initialWizardState, manualEntries: [entry('a'), entry('b')] };
    const updated = wizardReducer(state, {
      type: 'UPDATE_MANUAL_ENTRY',
      entry: { ...entry('a'), label: 'X' },
    });
    expect(updated.manualEntries.map((e) => [e.id, 'label' in e ? e.label : ''])).toEqual([
      ['a', 'X'],
      ['b', 'ACME'],
    ]);
    expect(
      wizardReducer(state, { type: 'REMOVE_MANUAL_ENTRY', id: 'zzz' }).manualEntries.map((e) => e.id),
    ).toEqual(['a', 'b']);
  });

  it('does not clear the results when only the prepared input is set', () => {
    expect(wizardReducer(withResults, { type: 'SET_PREPARED', prepared: prepared() }).outcome).toBe(blocked);
  });
});

describe('wizardReducer: results', () => {
  it('toggles the entered mark of a field', () => {
    const marked = wizardReducer(initialWizardState, { type: 'TOGGLE_ENTERED', fieldId: 'app5.salePrice' });
    expect(marked.entered['app5.salePrice']).toBe(true);
    const unmarked = wizardReducer(marked, { type: 'TOGGLE_ENTERED', fieldId: 'app5.salePrice' });
    expect(unmarked.entered['app5.salePrice']).toBe(false);
  });

  it('stores a finished outcome and stops the calculating flag', () => {
    const started = wizardReducer(initialWizardState, { type: 'CALCULATION_STARTED' });
    expect(started.calculating).toBe(true);
    const finished = wizardReducer(started, { type: 'CALCULATION_FINISHED', outcome: blocked });
    expect(finished).toMatchObject({ calculating: false, outcome: blocked, selectedFieldId: null });
  });

  it('selects a field and a section', () => {
    const state = run(
      initialWizardState,
      { type: 'SELECT_FIELD', fieldId: 'app5.loss' },
      { type: 'SELECT_SECTION', sectionId: 'app8p1' },
    );
    expect(state).toMatchObject({ selectedFieldId: 'app5.loss', sectionId: 'app8p1' });
  });

  it('loads the example: step 3, Revolut, the files, and the example flag', () => {
    const files = [{ id: 'a', name: 'example.csv', bytes: new Uint8Array([1]) }];
    const state = wizardReducer(
      { ...initialWizardState, brokers: ['manual'], step: 1 },
      { type: 'LOAD_EXAMPLE', files },
    );
    expect(state).toMatchObject({
      step: 3,
      maxReachedStep: 3,
      brokers: ['revolut'],
      files,
      example: true,
      outcome: null,
      prepared: null,
    });
  });

  it('forgets the example when a real file is added or on reset', () => {
    const file = { id: 'b', name: 'mine.csv', bytes: new Uint8Array([2]) };
    const example = wizardReducer(initialWizardState, { type: 'LOAD_EXAMPLE', files: [] });
    expect(wizardReducer(example, { type: 'ADD_FILES', files: [file] }).example).toBe(false);
    expect(wizardReducer(example, { type: 'RESET' })).toEqual(initialWizardState);
  });

  it('drops the example files when the user adds their own', () => {
    const exampleFile = { id: 'x', name: 'example.csv', bytes: new Uint8Array([1]) };
    const mine = { id: 'b', name: 'mine.csv', bytes: new Uint8Array([2]) };
    const example = wizardReducer(initialWizardState, { type: 'LOAD_EXAMPLE', files: [exampleFile] });
    expect(wizardReducer(example, { type: 'ADD_FILES', files: [mine] }).files).toEqual([mine]);
  });

  it('clears the selected field with null', () => {
    const state = run(
      initialWizardState,
      { type: 'SELECT_FIELD', fieldId: 'app5.loss' },
      { type: 'SELECT_FIELD', fieldId: null },
    );
    expect(state.selectedFieldId).toBeNull();
  });

  it('goes back to the start on reset', () => {
    const state = run(initialWizardState, { type: 'TOGGLE_BROKER', brokerId: 'revolut' }, { type: 'RESET' });
    expect(state).toEqual(initialWizardState);
  });
});

describe('canAdvance', () => {
  it('step 1 needs a broker', () => {
    expect(canAdvance(initialWizardState)).toBe(false);
    expect(canAdvance({ ...initialWizardState, brokers: ['revolut'] })).toBe(true);
  });

  it('step 2 needs a recognised file and no blocking issue', () => {
    const at2 = { ...initialWizardState, step: 2 as const };
    expect(canAdvance(at2)).toBe(false);
    expect(canAdvance({ ...at2, prepared: prepared() })).toBe(true);
    expect(canAdvance({ ...at2, prepared: prepared({ files: [{ name: 'x.pdf', status: 'pdf' }] }) })).toBe(
      false,
    );
    const blockingIssue = {
      severity: 'blocking' as const,
      code: 'file-is-pdf' as const,
      params: { file: 'x.pdf' },
    };
    expect(canAdvance({ ...at2, prepared: prepared({ issues: [blockingIssue] }) })).toBe(false);
    expect(
      canAdvance({ ...at2, prepared: prepared({ issues: [{ ...blockingIssue, severity: 'warning' }] }) }),
    ).toBe(true);
  });

  it('step 2 is enough with only a manual entry, but not with a blocking issue', () => {
    const at2 = { ...initialWizardState, step: 2 as const, manualEntries: [entry('m1')] };
    expect(canAdvance({ ...at2, prepared: prepared({ files: [] }) })).toBe(true);
    expect(canAdvance(at2)).toBe(false); // nothing prepared yet
    expect(canAdvance({ ...at2, prepared: prepared({ files: [] }), manualEntries: [] })).toBe(false);
    const blockingIssue = {
      severity: 'blocking' as const,
      code: 'file-is-pdf' as const,
      params: { file: 'x.pdf' },
    };
    expect(canAdvance({ ...at2, prepared: prepared({ files: [], issues: [blockingIssue] }) })).toBe(false);
  });

  it('step 3 needs an ok outcome and step 4 has no Next', () => {
    const at3 = { ...initialWizardState, step: 3 as const };
    expect(canAdvance(at3)).toBe(false);
    expect(canAdvance({ ...at3, outcome: blocked })).toBe(false);
    expect(canAdvance({ ...initialWizardState, step: 4 })).toBe(false);
  });
});

describe('wizardReducer: file names', () => {
  const named = (id: string, name: string): UploadedFile => ({ ...file(id), name });
  const names = (state: WizardState): string[] => state.files.map((f) => f.name);

  it('numbers a repeated name, whether it comes in one go or later', () => {
    const state = run(
      initialWizardState,
      { type: 'ADD_FILES', files: [named('1', 'h.csv'), named('2', 'h.csv')] },
      { type: 'ADD_FILES', files: [named('3', 'h.csv')] },
    );
    expect(names(state)).toEqual(['h.csv', 'h.csv (2)', 'h.csv (3)']);
  });

  it('keeps the other names when a file is removed, and reuses only a free one', () => {
    const state = run(
      initialWizardState,
      { type: 'ADD_FILES', files: [named('1', 'h.csv'), named('2', 'h.csv')] },
      { type: 'REMOVE_FILE', id: '1' },
    );
    expect(names(state)).toEqual(['h.csv (2)']);
    const again = run(state, { type: 'ADD_FILES', files: [named('3', 'h.csv'), named('4', 'h.csv')] });
    expect(names(again)).toEqual(['h.csv (2)', 'h.csv', 'h.csv (3)']);
  });
});
