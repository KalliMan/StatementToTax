import { PAYOUT_KINDS } from '../../core/events';
import type { UserAnswers } from '../../pipeline';

/**
 * The answers of the check step, kept in the browser tab (sessionStorage) so that a reload does not lose them. The
 * files, their rows, the manual entries and the results are never stored: after a reload the user adds the files
 * again and the answers apply to them. See docs/plans/step-20-keep-answers.md.
 */
export interface SavedAnswers {
  answers: UserAnswers;
  /** File name -> digest of the content the answers were given for (see `dropAnswersOfChangedFiles`). */
  fileDigests: Record<string, string>;
}

const KEY = 'statementtotax-answers';
const VERSION = 1;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isMap = (v: unknown, valid: (value: string) => boolean): v is Record<string, string> =>
  isRecord(v) && Object.values(v).every((value) => typeof value === 'string' && valid(value));

const oneOf =
  (...options: string[]) =>
  (value: string): boolean =>
    options.includes(value);

const isPair = (v: unknown): boolean =>
  Array.isArray(v) && v.length === 2 && v.every((key) => typeof key === 'string');

function isAnswers(v: unknown): v is UserAnswers {
  if (!isRecord(v)) return false;
  const optional = (value: unknown, valid: (s: string) => boolean): boolean =>
    value === undefined || isMap(value, valid);
  return (
    isMap(v.countries, (c) => /^[A-Z]{2}$/.test(c)) &&
    optional(v.migrations, oneOf('rename', 'swap')) &&
    optional(v.transfers, oneOf('same-coins', 'separate')) &&
    optional(v.cryptoValues, (a) => /^\d+(\.\d+)?$/.test(a)) &&
    optional(v.securities, () => true) &&
    optional(v.payoutKinds, oneOf(...PAYOUT_KINDS)) &&
    (v.sameSecurity === undefined || (Array.isArray(v.sameSecurity) && v.sameSecurity.every(isPair)))
  );
}

/** The answers that name rows of files by file name and row number. */
const rowAnswerIds = (answers: UserAnswers): string[] =>
  [answers.migrations, answers.transfers, answers.cryptoValues].flatMap((map) => Object.keys(map ?? {}));

/** Event ids look like `binance:file.csv:12`. */
const namesFile = (id: string, file: string): boolean => id.includes(`:${file}:`);

export function hasAnswers(answers: UserAnswers): boolean {
  return Object.values(answers).some((part) => Object.keys(part ?? {}).length > 0);
}

/** A short fingerprint that tells two versions of a file apart (cyrb53; not meant to resist an attacker). */
export function digestOf(bytes: Uint8Array): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${bytes.length}-${(b >>> 0).toString(16)}${(a >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * An answer about "row 12 of h.csv" must not reach another trade when a different file with that name is added, so
 * the answers that name rows of such a file are forgotten and asked again.
 */
export function dropAnswersOfChangedFiles(answers: UserAnswers, changed: string[]): UserAnswers {
  if (!rowAnswerIds(answers).some((id) => changed.some((file) => namesFile(id, file)))) return answers;
  const keep = <T extends string>(map: Record<string, T> | undefined): Record<string, T> =>
    Object.fromEntries(
      Object.entries(map ?? {}).filter(([id]) => !changed.some((file) => namesFile(id, file))),
    ) as Record<string, T>;
  return {
    ...answers,
    migrations: keep(answers.migrations),
    transfers: keep(answers.transfers),
    cryptoValues: keep(answers.cryptoValues),
  };
}

/** Writes the answers, or removes them when there are none. A browser that refuses storage changes nothing else. */
export function saveAnswers({ answers, fileDigests }: SavedAnswers, taxYear: number): void {
  try {
    if (!hasAnswers(answers)) {
      window.sessionStorage.removeItem(KEY);
      return;
    }
    // A file no answer names is not mentioned at all.
    const ids = rowAnswerIds(answers);
    const named = Object.entries(fileDigests).filter(([file]) => ids.some((id) => namesFile(id, file)));
    window.sessionStorage.setItem(
      KEY,
      JSON.stringify({ version: VERSION, taxYear, answers, fileDigests: Object.fromEntries(named) }),
    );
  } catch {
    // Storage is off or full: the answers live only in the page, as they did before.
  }
}

/** The answers of this tab before the reload, or null. Anything not exactly as written is ignored as a whole. */
export function loadAnswers(taxYear: number): SavedAnswers | null {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null');
    if (!isRecord(saved) || saved.version !== VERSION || saved.taxYear !== taxYear) return null;
    const { answers, fileDigests } = saved;
    if (!isAnswers(answers) || !isMap(fileDigests, () => true) || !hasAnswers(answers)) return null;
    return { answers, fileDigests };
  } catch {
    return null;
  }
}
