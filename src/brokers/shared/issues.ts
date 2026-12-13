import type { Issue, IssueCode } from '../../core/issues';

/** A blocking issue about one row of a file. */
export function rowIssue(
  broker: string,
  code: IssueCode,
  file: string,
  row: number,
  params: Record<string, string> = {},
): Issue {
  return { severity: 'blocking', code, source: { broker, file, row }, params };
}

/** A blocking issue about a whole file (row 0). */
export function fileIssue(
  broker: string,
  code: IssueCode,
  file: string,
  params: Record<string, string> = {},
): Issue {
  return rowIssue(broker, code, file, 0, params);
}

/**
 * Compares a header row with the expected columns (matched by name, any order).
 * Returns a blocking `header-mismatch` issue when a column is missing, unexpected or repeated, else null.
 */
export function headerMismatch(
  broker: string,
  file: string,
  line: number,
  cells: readonly string[],
  expected: readonly string[],
): Issue | null {
  const missing = expected.filter((column) => !cells.includes(column));
  const unexpected = cells.filter((cell, i) => !expected.includes(cell) || cells.indexOf(cell) !== i);
  if (missing.length === 0 && unexpected.length === 0) return null;
  return rowIssue(broker, 'header-mismatch', file, line, {
    file,
    missing: missing.join(', '),
    unexpected: unexpected.join(', '),
  });
}
