# StatementToTax

[![Deploy](https://github.com/KalliMan/StatementToTax/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/KalliMan/StatementToTax/actions/workflows/deploy.yml) [![Live demo](https://img.shields.io/badge/live%20demo-try%20it-2ea44f)](https://statementtotax.com)

**From broker statement to the Bulgarian annual tax return, in the browser, with no upload.**

Free, no sign-up. Live: **[statementtotax.com](https://statementtotax.com)**
([in English](https://statementtotax.com/en/)) · try **"Разгледайте пример"** for a run on made-up data.

A Bulgarian tax resident who invests through a foreign broker has to turn a year of trades and dividends into
Appendix 5 (sales) and Appendix 8 (foreign holdings and dividends) of the annual return. That means converting
every amount at the Bulgarian National Bank rate of its own day and computing weighted-average costs across
brokers. Broker interest goes in Appendix 6, with the credit for any foreign tax in Appendix 9, and crypto sales
and swaps go in Appendix 5 under their own code. Facebook and Instagram payouts to creators go in Appendix 3 or
Appendix 6, depending on the kind of income the user chooses. StatementToTax reads the export files of the broker or crypto
exchange and shows the filled-in pages of the official form, with a copy button on every value and an
explanation of how each number was worked out.

> Безплатен инструмент с отворен код, който работи изцяло в браузъра: качвате извлеченията от брокера или
> крипто борсата си и виждате попълнени Приложение 5 и Приложение 8 на годишната данъчна декларация, поле по поле.

![The results shown as the official Appendix 5 form](docs/images/appendix-5.png)

<details>
<summary>More screenshots (all from the built-in example with made-up data)</summary>

**Start: pick the broker, or open the example**

![Step 1](docs/images/start.png)

**Appendix 8: holdings on 31 December and foreign dividends with the tax credit**

![Appendix 8](docs/images/appendix-8-part-3.png)

**A checklist built from the user's own results, with drawings of the form showing where to tick**

![Before-you-start checklist](docs/images/checklist.png)

**Works on a phone (375 px and up)**

<img src="docs/images/phone.png" alt="Phone layout" width="300">

</details>

## Privacy by design

- **No backend for your files.** The app is a static site on GitHub Pages. Files are read with the File API and
  processed in memory, so nothing leaves the device. The only server code is a small Cloudflare Worker
  ([`workers/contact/`](workers/contact)) that emails the text of the contact form to the maintainer; it keeps no
  copy and never sees files.
- **Only your answers survive a reload.** Files, manual entries and results are never stored. The answers of the
  check step (for example the country of a share) are kept in the tab's `sessionStorage`, which the browser deletes
  when the tab is closed.
- **No outgoing connections for your data.** The Content-Security-Policy allows requests only to the site itself
  and to Cloudflare Web Analytics, which serves static files and counts page views. Exchange rates ship with the
  app as static files. Files are never put into a request. Only the separate contact page (`/contact/`) may also
  connect to the contact Worker.
- **Works offline.** After the first visit a service worker (`scripts/service-worker.js`, about 60 lines) keeps a
  copy of every page, the BNB rates and the fonts, so the tool keeps working with the network switched off, which
  is also the easiest way for a user to check that nothing is sent. The site can be installed as an app.
- **Explained to users.** [`/nasoki/sigurnost/`](https://statementtotax.com/nasoki/sigurnost/) explains in Bulgarian
  what happens to the files, what the analytics beacon sends, and how to check it (Network tab, offline test,
  source code).
- **No embedding.** The tool and the contact form do not start inside another site's frame. GitHub Pages cannot
  send the header that forbids framing, so the pages check it themselves.
- **No accounts, no cookies.** Visits are counted with Cloudflare Web Analytics, which uses no cookies and does not
  see the files you open.
- **No real data in the repository.** Tests, fixtures and the in-app example use invented portfolios only.

## What it does

| Area      | Details                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brokers   | Revolut (account statement and P&L, CSV; crypto account statement, CSV), E*Trade / Morgan Stanley at Work (Benefit History and Gains & Losses, Excel), Trading 212 (history export, CSV), Interactive Brokers (Activity Statement, CSV), Binance (Transaction History, CSV), KuCoin (spot orders, convert orders, deposits, withdrawals and Earn profit, CSV), and manual entry for anything else (shares, funds, crypto, and Facebook / Instagram payouts from Meta). Trading 212, Interactive Brokers, Binance and KuCoin are marked "Демо" until they are checked against real exports                                                                  |
| Tax rules | Bulgaria, tax year 2026: weighted-average cost across brokers, BNB rate of each event's Sofia date, pre-2026 amounts through leva at the fixed 1.95583, 5% dividend tax with foreign tax credit, 10% tax on broker interest with foreign tax credit. Crypto: sales and crypto-to-crypto swaps taxed with shares as one base, weighted-average cost per coin across exchanges, stablecoins at par, moves between your own exchanges not counted as sales, staking rewards at cost 0, token renames followed. Creator payouts: the user chooses the kind of income for each monetization tool (flat expenses of 25% or 40% in Appendix 3, none for code 606) |
| Output    | The official Appendix 3 Part I up to row 6 (codes 304, 306 and 307), Appendix 5 Table 2 (codes 508 and 5082), Appendix 6 Part I (codes 603 and 606), Appendix 8 Parts I and III and Appendix 9 Part II, laid out like the 2025 NAP forms, plus a field-by-field view with explanations, a checklist for the NAP portal and a CSV download. Crypto held on 31 December is listed for information                                                                                                                                                                                                                                                            |
| Safety    | Any row the tool does not fully understand stops the calculation with the file, row and reason. Unsettled legal points are listed openly, with the default the tool uses. Not calculated for creator payouts: social security, VAT registration, advance tax and Appendix 2; tax withheld on a payout is refused                                                                                                                                                                                                                                                                                                                                           |
| Rates     | BNB reference rates ship with the app as static files. A scheduled GitHub Action fetches the day's rates every weekday evening and redeploys; a date the shipped data does not reach yet stops the run instead of using an older rate                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Guides    | Plain-HTML guide pages in Bulgarian under [`/nasoki/`](https://statementtotax.com/nasoki/): per broker, crypto (Revolut, Binance, KuCoin), Appendix 5, Appendix 8, the BNB rate and file safety                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Languages | Bulgarian (default) and English, which has its own start page at [`/en/`](https://statementtotax.com/en/); the guides are in Bulgarian only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Engineering

- **Stack:** TypeScript (strict), React 19, Vite, Vitest, ESLint, Prettier. Fonts Fira Sans and IBM Plex Mono,
  self-hosted, Latin and Cyrillic only.
- **Exact money:** all amounts, quantities and rates use `decimal.js`. No floating point anywhere in the
  calculation.
- **Architecture:**
  - A framework-free engine: `core`, `brokers`, `rates`, `tax/bg` and `pipeline`. It is pure TypeScript and
    runs in Node for tests.
  - A React front end organised by feature: `features/brokerPick`, `upload`, `check`, `results`,
    `manualEntry`, `example` and `contact`.
  - Each broker is a plug-in that turns its files into broker-neutral events. The tax module never knows which
    broker an event came from.
- **Own .xlsx reader:** a small parser built on `fflate`, so Excel exports are read in the browser without a
  large spreadsheet library.
- **Tests:** 850+ unit and component tests: the tax engine against hand-worked examples, each broker reader,
  the pipeline end to end, and the UI flows. Playwright browser tests run on the built site and also check that
  no file data is sent anywhere.
- **CI/CD:** GitHub Actions run lint, format check, typecheck, tests, build and browser tests on every
  pull request, and again before every deployment to GitHub Pages from `main`.
- **Process:** every step has a written plan in [`docs/plans/`](docs/plans) (goal, decisions, contracts, edge
  cases, verification) and lands as one reviewed pull request. The project rules are in
  [CLAUDE.md](CLAUDE.md).

## What's new

The major updates, newest first, are in [CHANGELOG.md](CHANGELOG.md).

## Run it locally

Requires Node 24 (see `.nvmrc`).

```
npm ci
npm run dev          # start the dev server
npm test             # unit and component tests
npm run e2e          # browser tests of the built site (first: npx playwright install chromium)
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm run build        # production build into dist/
SEC_USER_AGENT="Your Name you@example.com" npm run countries:fetch   # rebuild the issuer-country table from SEC EDGAR
```

## Disclaimer

The tool is not tax advice. You are responsible for the return you file. / Инструментът не е данъчна
консултация. Вие отговаряте за подадената декларация.

## License

GNU Affero General Public License v3.0 only (AGPL-3.0-only), see [LICENSE](LICENSE).

You may use, change and host this tool, including commercially, but if you run a modified version as a
website or other network service you must offer its users the complete source code of your version under the
same licence. Versions published before this change remain available under Apache-2.0.

The licence does not grant any right to the name "StatementToTax" or the statementtotax.com domain, so a copy
you host should use a different name.
