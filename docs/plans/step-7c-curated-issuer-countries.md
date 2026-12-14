# Step 7c: a hand-checked list of well-known issuers, so suggestions work now

## 1. Goal

The maintainer (14 Dec 2026), on the check page: "these still does not try to guess the country". The SEC table
from step 7 is still empty (the SEC rate-limited the download), and Revolut files carry no ISIN, so popular
shares get no suggestion. Ship a hand-checked offline list of well-known tickers now. Suggestions then work
without the SEC table, and the SEC table only adds coverage later.

## 2. Decisions

1. **Data file:** `src/reference/knownIssuers.json`.
   - Shape: `{ "updated": "2026-12-14", "issuers": { "TICKER": { "country": "US", "name": "Company name" } } }`.
   - Only listed companies and funds, with public facts. No personal data.
2. **Coverage**, de-duplicated:
   - all current S&P 500 constituents;
   - all Nasdaq-100 constituents;
   - about 80 popular foreign shares traded in the US as ADRs or direct listings (for example TSM, ASML, BABA,
     NVO, SAP, SHEL, AZN, TM, SONY, BHP, UL, BP, HSBC, RIO, PDD, JD, BIDU, NIO, SE, SPOT, SHOP, ARM, NU, INFY, HDB,
     MELI, RY, TD, ENB, TTE, SNY, GSK, DEO, BTI, NVS, UBS, ING, PHG, ERIC, NOK, VALE, PBR, ITUB, BUD, STLA, RACE,
     LULU, CP, CNI, SU, MFC, BCS, LYG, NWG, E, EQNR, ABBV and so on). Use the common US ticker.
   - about 40 of the most traded US ETFs (SPY, VOO, IVV, QQQ, VTI, VT, VXUS, VEA, VWO, SCHD, VYM, VIG, GLD, SLV,
     TLT, IEF, BND, AGG, ARKK, XLK, XLF, XLE, XLV, SMH, SOXX, DIA, IWM, JEPI, JEPQ, VNQ and so on). Their country
     is the fund's domicile, US.
3. **Country = country of incorporation (legal domicile), not headquarters.** This is the same meaning as the
   SEC's stateOfIncorporation.
   - For S&P 500 and Nasdaq-100 names, the default is US.
   - Each company that is not incorporated in the US must be checked one by one with a web search: its 10-K cover
     page, or its Wikipedia infobox "Incorporated in" or "Domicile".
   - Known examples to check: Accenture IE, Medtronic IE, Eaton IE, Johnson Controls IE, Linde IE (or GB, check),
     Trane IE, Seagate IE, Aon IE, Allegion IE, STERIS IE, Chubb CH, Garmin CH, TE Connectivity IE (moved from CH,
     check), NXP NL, LyondellBasell NL, Aptiv JE (check), Amcor JE, Royal Caribbean LR, Norwegian Cruise BM,
     Arch Capital BM, Everest BM, Smurfit Westrock IE, Bunge CH (check), Liberty Global, PDD KY, Arm GB, ASML NL,
     AstraZeneca GB, CCEP GB, Ferrari NL, Atlassian US (check), Check Point IL, CrowdStrike US, Mobileye US (check).
   - If a value cannot be confirmed, leave that ticker out rather than guess.
4. **Lookup order** in `suggestCountry`: SEC table, then known issuers, then ISIN prefix.
   - The new source id is `'list'`. bg text: „списък на известни компании“; en: "list of well-known companies".
   - The suggestion type becomes `source: 'sec' | 'list' | 'isin'`.
   - The same ticker normalisation as the SEC lookup (`.` and `/` to `-`).
5. **Loading:** bundle the file in the same lazy chunk as the SEC table. Load both in `loadIssuerCountries`, and
   add `known: Record<string, string>` (ticker to country) to `IssuerTable`. Keep the `name` in the JSON for
   review; the app reads only `country`.
6. **Test** `src/reference/knownIssuers.test.ts` checks the following:
   - every country is a valid code in `src/lib/countries`;
   - every key is upper case;
   - the file has at least 550 entries;
   - spot values: MSFT US, AAPL US, ACN IE, MDT IE, TSM TW, ASML NL, BABA KY, SPY US.
7. **Privacy:** this is public market data and does not reveal anyone's holdings. The local commit check may still
   flag tickers. If it blocks, stop and report the exact message. Do not work around it.

## 3. Files

1. `src/reference/knownIssuers.json` (new).
2. `src/reference/issuerCountries.ts` and its test: load and look up.
3. `src/reference/knownIssuers.test.ts` (new).
4. `src/pipeline/types.ts`: the source union.
5. `src/i18n/bg.ts`, `en.ts`: `check.suggestionSources.list`.
6. `src/features/check/CountryForm.tsx` only if it maps sources explicitly.

## 4. Steps

1. Build the JSON, with web research for the non-US names. Record in the commit message, in one line each, the
   sources you used (for example the Wikipedia S&P 500 list as of today).
2. Lookup, i18n and tests. Green.
3. Prettier, lint, format:check, typecheck, test and build.

## 5. Verification

The unit tests above. Also, in the app example (or a test), a held made-up instrument with the ticker AAPL and no
country gets the suggestion "САЩ (списък на известни компании)".
