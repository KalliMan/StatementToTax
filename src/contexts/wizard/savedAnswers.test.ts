import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserAnswers } from '../../pipeline';
import { digestOf, dropAnswersOfChangedFiles, loadAnswers, saveAnswers } from './savedAnswers';
import { initialWizardState, wizardReducer } from './WizardReducer';

const KEY = 'statementtotax-answers';
const answers: UserAnswers = {
  countries: { ACME: 'US' },
  migrations: { 'revolut:c.csv:2|revolut:c.csv:3': 'rename' },
  transfers: { 'binance:h.csv:5|kucoin:d.csv:2': 'same-coins' },
  cryptoValues: { 'binance:h.csv:7': '120.5', 'kucoin:d.csv:9': '10' },
  securities: { 'ACME|broker:revolut|ACME': 'separate' },
  sameSecurity: [['isin:US0000000001', 'broker:revolut|ACME']],
  payoutKinds: { 'content-monetization': 'freelance', stars: 'ads' },
};
const bytes = (text: string) => new TextEncoder().encode(text);

describe('saved answers', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives back every kind of answer', () => {
    const fileDigests = { 'h.csv': '1-a', 'd.csv': '1-b', 'c.csv': '1-c' };
    saveAnswers({ answers, fileDigests }, 2026);
    expect(loadAnswers(2026)).toEqual({ answers, fileDigests });
  });

  it('does not mention a file that no answer names', () => {
    saveAnswers({ answers: { countries: { ACME: 'US' } }, fileDigests: { 'private.csv': '1-a' } }, 2026);
    expect(window.sessionStorage.getItem(KEY)).not.toContain('private.csv');
  });

  it('removes the stored answers when none are left', () => {
    saveAnswers({ answers, fileDigests: {} }, 2026);
    saveAnswers({ answers: { countries: {}, cryptoValues: {} }, fileDigests: {} }, 2026);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('ignores the answers of another tax year', () => {
    saveAnswers({ answers, fileDigests: {} }, 2026);
    expect(loadAnswers(2027)).toBeNull();
  });

  it.each([
    ['text that is not JSON', '{'],
    ['another version', JSON.stringify({ version: 2, taxYear: 2026, answers, fileDigests: {} })],
    [
      'an amount that is not a number',
      JSON.stringify({
        version: 1,
        taxYear: 2026,
        answers: { countries: {}, cryptoValues: { a: '1e5' } },
        fileDigests: {},
      }),
    ],
    [
      'an unknown choice',
      JSON.stringify({
        version: 1,
        taxYear: 2026,
        answers: { countries: {}, transfers: { a: 'maybe' } },
        fileDigests: {},
      }),
    ],
    [
      'an unknown kind of income',
      JSON.stringify({
        version: 1,
        taxYear: 2026,
        answers: { countries: {}, payoutKinds: { stars: 'salary' } },
        fileDigests: {},
      }),
    ],
  ])('ignores %s', (_, text) => {
    window.sessionStorage.setItem(KEY, text);
    expect(loadAnswers(2026)).toBeNull();
  });

  it('works without storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('off');
    });
    expect(() => saveAnswers({ answers, fileDigests: {} }, 2026)).not.toThrow();
    expect(loadAnswers(2026)).toBeNull();
  });
});

describe('answers and changed files', () => {
  it('tells two contents apart', () => {
    expect(digestOf(bytes('a,b\n1,2'))).toBe(digestOf(bytes('a,b\n1,2')));
    expect(digestOf(bytes('a,b\n1,2'))).not.toBe(digestOf(bytes('a,b\n1,3')));
  });

  it('forgets only the answers that name rows of the changed file', () => {
    expect(dropAnswersOfChangedFiles(answers, ['h.csv'])).toEqual({
      ...answers,
      transfers: {},
      cryptoValues: { 'kucoin:d.csv:9': '10' },
    });
    expect(dropAnswersOfChangedFiles(answers, ['other.csv'])).toBe(answers);
  });

  it('keeps the answers when the same file is added again, and drops them for another one with its name', () => {
    const file = (text: string) => ({ id: text, name: 'h.csv', bytes: bytes(text) });
    const before = {
      ...initialWizardState,
      answers,
      fileDigests: { 'h.csv': digestOf(bytes('one')) },
      restored: true,
    };
    expect(wizardReducer(before, { type: 'ADD_FILES', files: [file('one')] }).answers).toBe(answers);
    const other = wizardReducer(before, { type: 'ADD_FILES', files: [file('two')] });
    expect(other.answers.cryptoValues).toEqual({ 'kucoin:d.csv:9': '10' });
    expect(other.answers.countries).toEqual({ ACME: 'US' });
  });

  it('deletes the answers and the note about them on request', () => {
    const state = wizardReducer(
      { ...initialWizardState, answers, restored: true },
      { type: 'CLEAR_ANSWERS' },
    );
    expect(state).toEqual(initialWizardState);
  });
});
