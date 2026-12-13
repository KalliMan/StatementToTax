// Only the file names are needed, so the series themselves are never loaded here.
const shippedPaths = Object.keys(import.meta.glob('./data/*/*.json'));

/** The currencies with a BNB rate series shipped in `src/rates/data` (the folder names), sorted. */
export const shippedCurrencies: readonly string[] = [
  ...new Set(
    shippedPaths.map((path) => /^\.\/data\/([^/]+)\//.exec(path)?.[1] ?? '').filter((c) => c !== ''),
  ),
].sort();

/** The currencies a user may pick for a manual entry: euro, leva and every shipped series. */
export const manualCurrencies: readonly string[] = ['EUR', 'BGN', ...shippedCurrencies];
