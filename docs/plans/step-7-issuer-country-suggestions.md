# Step 7: suggest the issuer country when the files do not give it

## 1. Goal

The maintainer (14 Dec 2026) asked whether the tool can work out a share's country itself, instead of asking.
The check page asks for the country of every holding or dividend payer whose files give none. A typical case
is a Revolut share that was bought and never sold, so the P&L never lists it.

The tool now **suggests** a country, and the user accepts it with one click. It never sets a country silently
(product rule 1).

## 2. Decisions

1. **Two offline sources**, in this order:
   1. **SEC register (`sec`).** A table ticker → country of incorporation (ISO alpha-2), built from public SEC
      EDGAR data by a script and shipped with the app.
   2. **ISIN prefix (`isin`).** When the instrument has an ISIN, its first two letters, if they are a country
      code that `src/lib/countries` knows.

   The SEC table comes first. An ADR has a US ISIN while the issuer is foreign, and the table gives the
   issuer's country.

2. **No automatic answer.** The country form keeps every select empty until the user acts. Each row that has
   a suggestion shows the suggestion and its source under the select. A button above the list, "Приеми
   предложенията", sets every suggested row that is still empty (one `setCountry` per row). The user can still
   change any row. Rows with no suggestion are unchanged.
3. **Where the suggestion is computed.** `instrumentsNeedingCountry` adds
   `suggestion?: { country: string; source: 'sec' | 'isin' }` to each `MissingCountry`. The pipeline is the
   engine side, so the table is imported there, not in the UI.
4. **The table file.**
   - `src/reference/issuerCountries.json`, shaped
     `{ "source": "SEC EDGAR", "fetched": "YYYY-MM-DD", "countries": { "TICKER": "US", … } }`.
   - Keys are upper-case tickers. Only tickers with a known country are included.
   - Ticker share-class forms: store the ticker as the SEC gives it (for example `BRK-B`). The lookup also tries
     the symbol with `.` and `/` replaced by `-`.
5. **The build script** `scripts/fetch-issuer-countries.ts` (Node 24, same style as
   `scripts/fetch-bnb-rates.ts`):
   1. Downloads `https://www.sec.gov/files/company_tickers_exchange.json` (cik, name, ticker, exchange).
   2. For each CIK, reads `stateOfIncorporation` from
      `https://data.sec.gov/submissions/CIK##########.json` (10-digit zero-padded). Requests are paced at no
      more than 5 per second. A failed request is retried twice, then that CIK is skipped and counted in the
      summary.
   3. Maps the EDGAR state/country code to ISO alpha-2:
      - Every US state code and `DC` → `US`.
      - Foreign EDGAR codes go through a mapping table in `scripts/lib/edgarCountryCodes.ts`. Copy it from the
        SEC's published "EDGAR State and Country Codes" list.
      - An unknown or empty code → the ticker is left out.
   4. Writes the JSON sorted by ticker and prints a summary (tickers written, left out, failed).
   - **User-Agent.** The SEC requires one with a name and a contact email. The script reads it from the
     environment variable `SEC_USER_AGENT` and refuses to run without it. The value is never written to the
     repo, to the output file or to logs.
   - npm script: `"countries:fetch": "node scripts/fetch-issuer-countries.ts"`.
   - The implementer does **not** run it against the SEC: it needs the maintainer's chosen User-Agent. The
     reviewer runs it afterwards and commits the data.
   - Until then, `issuerCountries.json` is committed with an empty `countries` object and `"fetched": ""`.
6. **Pure helpers, unit-tested without network:** `scripts/lib/edgarCountryCodes.ts` (code → ISO) and
   `scripts/lib/buildIssuerTable.ts`. The latter is
   `(tickers: {ticker, cik}[], incorporation: Map<cik, code>) => Record<string, string>`.
7. **Bundle size.** The JSON may be about 10,000 entries (around 150 KB raw).
   - Load it with a dynamic `import()` in `src/reference/issuerCountries.ts`, so it is a separate chunk. The
     pipeline's suggestion function takes the loaded table as a parameter.
   - `useCalculation` loads it once, before calling `compute`, the same way rates are loaded. Read
     `useCalculation.ts` and `loadRates.ts` and mirror them.
   - Tests pass a small made-up table.
8. **Text.** The suggestion line reads "Предложение: {country} ({source})", with sources
   „регистър на SEC (държава на учредяване)“ and „ISIN“. The form lead gains one sentence: „Предложенията са
   от публични данни, проверете ги.“

## 3. Files

Create:

1. `scripts/lib/edgarCountryCodes.ts` and its test.
2. `scripts/lib/buildIssuerTable.ts` and its test.
3. `scripts/fetch-issuer-countries.ts`
4. `src/reference/issuerCountries.json` (empty table, decision 5).
5. `src/reference/issuerCountries.ts`:
   `loadIssuerCountries(): Promise<IssuerTable>` and `suggestCountry(instrument, table)`, plus a test.

Change: 6. `src/pipeline/types.ts`: `MissingCountry.suggestion?`. 7. `src/pipeline/enrich.ts` and `compute.ts`: pass the table and fill `suggestion`; tests. 8. `src/features/check/useCalculation.ts`: load the table. 9. `src/features/check/CountryForm.tsx` and `check.css`: the suggestion line and the accept button. 10. `src/i18n/bg.ts`, `en.ts`. 11. `package.json`: the npm script. 12. `src/features/check/*` tests or `src/app/App.test.tsx`: the accept button. 13. `README.md`: one line under "Run it locally" for `countries:fetch` (with `SEC_USER_AGENT`).

## 4. Patterns to copy

- Script: `scripts/fetch-bnb-rates.ts` and `scripts/lib/parseBnbCsv.ts` with its test.
- Lazy JSON loading: `src/rates/loadRates.ts`.
- Country codes and names: `src/lib/countries.ts`.

## 5. Contracts

```ts
// src/reference/issuerCountries.ts
export interface IssuerTable {
  source: string;
  fetched: string;
  countries: Record<string, string>;
}
export function loadIssuerCountries(): Promise<IssuerTable>;
export function suggestCountry(
  i: { symbol: string; isin?: string },
  table: IssuerTable,
): { country: string; source: 'sec' | 'isin' } | undefined;

// pipeline/types.ts
export interface MissingCountry {
  symbol: string;
  isin?: string;
  name?: string;
  suggestion?: { country: string; source: 'sec' | 'isin' };
}
```

`compute(prepared, answers, issuerTable?)`: an absent table means no SEC suggestions. Keep existing callers and
tests working.

i18n (bg; en mirrors the keys), under `check`:

- `acceptSuggestions: 'Приеми предложенията'`
- `suggestion: 'Предложение: {country} ({source})'`
- `suggestionSources: { sec: 'регистър на SEC (държава на учредяване)', isin: 'ISIN' }`
- `countriesLead` gains: „Където има предложение, то е от публични данни: проверете го.“

## 6. Edge cases & don'ts

- Never set a country without a user action. Never override a country from a file or a user's answer.
- A table entry that is not a valid country in `src/lib/countries` is ignored.
- An ISIN prefix like `XS` or `EU` is not a country, so there is no suggestion.
- No network in the app at runtime; the CSP stays as it is.
- The script never logs or writes `SEC_USER_AGENT`.
- No real user data in tests (made-up tickers such as `ACME`, plus well-known public ones only as needed for
  the mapping tests, for example a US state code and a foreign EDGAR code).
- 375px: the suggestion line and button wrap.

## 7. Steps

1. `edgarCountryCodes.ts` and `buildIssuerTable.ts` with tests. Green.
2. `fetch-issuer-countries.ts` and the npm script (not run). Lint and typecheck green.
3. `issuerCountries.json` (empty) and `issuerCountries.ts` with tests. Green.
4. Pipeline suggestion, `compute` parameter, tests. Green.
5. `CountryForm` suggestion line and accept button, i18n, `useCalculation` loading, tests. Green.
6. README line. Prettier, lint, format:check, typecheck, test and build. Browser check with a temporary local
   table edit that you revert before committing, or the example with an extra held ticker in a test only.

## 8. Verification

- `suggestCountry`:
  - A table hit wins over the ISIN.
  - The ISIN `US…` without a table hit gives `isin` US.
  - `XS…` gives nothing.
  - `BRK.B` finds `BRK-B`.
- Pipeline: a held instrument without a country gets `suggestion` from a made-up table. An instrument with a
  country from a file is not in the list at all.
- UI:
  - The selects start empty, and the suggestions are shown.
  - "Приеми предложенията" fills only the suggested empty rows.
  - With every row filled, the calculation continues.
- `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build` are clean. The
  build output has the table in its own chunk.

## 9. Also in this PR: download instructions on the Files page

The maintainer (14 Dec 2026): the "Как да изтеглите файловете от …" instructions belong on the Files (upload)
page, not on the broker page.

- Move the how-to boxes, one per chosen broker that has `howTo` (today Revolut and E*Trade), from
  `BrokerPickStep.tsx` to `UploadStep.tsx`. Put them above the drop zone, with the same markup and texts.
  Move their CSS from `brokerPick.css` to `upload.css`.
- The broker page keeps only the broker cards, the example button and the "Скоро" line.
- Update `App.test.tsx`: the how-to is not on step 1, and it shows on step 2 for the chosen brokers only.
- Do this as step 0, before section 7's steps, and keep it green.

## 10. Also in this PR: common countries first in the country select

The maintainer (14 Dec 2026): put the most popular countries at the top.

- In `CountryForm` (and any other country select, e.g. manual entry), keep the native `<select>` (it already
  supports typing the first letters). Options: the empty choice, then `<optgroup label={m.countries.common}>`
  with, in this order, US, IE, NL, DE, GB, LU, FR, KY, BG, CH, then
  `<optgroup label={m.countries.all}>` with the full alphabetical list (the common ones appear in both).
- Put the list of common codes in `src/lib/countries.ts` as `COMMON_COUNTRY_CODES` and a helper
  `countryOptionGroups(lang)`, with a test.
- i18n: `countries: { common: 'Най-често', all: 'Всички държави' }` (en: 'Most common', 'All countries'); if a
  `countries` key already exists, add these two keys to it.
