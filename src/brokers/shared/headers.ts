export type ColumnSpec = readonly [name: string, occurrence?: number]; // occurrence 1-based, default 1

/**
 * Finds columns of a header row by name. A name that appears twice is found by occurrence: `['Vested Qty.', 2]` is
 * the second one. Extra columns are allowed. Returns the column index of each key, or the names that are missing.
 */
export function findColumns<K extends string>(
  header: readonly string[],
  required: Record<K, ColumnSpec>,
): { columns: Record<K, number> } | { missing: string[] } {
  const columns = {} as Record<K, number>;
  const missing: string[] = [];
  for (const key of Object.keys(required) as K[]) {
    const [name, occurrence = 1] = required[key];
    let seen = 0;
    let found = -1;
    for (let i = 0; i < header.length; i++) {
      if (header[i] === name && ++seen === occurrence) {
        found = i;
        break;
      }
    }
    if (found < 0) missing.push(occurrence === 1 ? name : `${name} (${occurrence})`);
    else columns[key] = found;
  }
  return missing.length > 0 ? { missing } : { columns };
}
