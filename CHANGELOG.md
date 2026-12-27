# Change history

The major updates to StatementToTax, newest first. Small fixes and wording changes are left out. Every step
has a written plan in [`docs/plans/`](docs/plans).

## December 2026

### Facebook and Instagram payouts to creators

- Payouts from Meta can now be typed in under „Ръчно въвеждане“: the monetization tool, the day the money arrived,
  the currency and the amount.
- The check step asks which kind of income they are, once for each tool. The tool never chooses, and nothing is
  preselected.
- The results fill in Appendix 3, Part I up to row 6 (codes 304, 306 and 307) or Appendix 6, code 606. Payouts
  marked as a trader's activity are only listed: Appendix 2 is not filled in.
- Social security, VAT registration and advance tax are not calculated. The checklist says that they exist.
- Tax withheld on a payout is not supported yet: such a payout is refused with a message. There is no reader for
  Meta's files yet.

### Your answers stay after a page reload

- The answers of the check step (countries, euro values of crypto trades, transfers, which shares are the same) are
  now kept when the page is reloaded. Add the files again and the answers apply to them.
- They are kept only in the browser tab, never sent anywhere, and can be deleted with one button. Files, manual
  entries and results are still not stored. The safety page describes this.
- If a different file with the same name is added, the crypto questions about its rows are asked again.

### The site says that it is free

- A line under the title, in Bulgarian and English, now says that the tool is free and needs no sign-up. Before, it
  was only in the small text of the first step.

### An English page with its own address

- The tool now opens in English at `statementtotax.com/en/`, so the English version can be found in search engines
  and shared as a link. The language buttons work as before.
- The start page says in its first lines that it helps with shares, dividends and crypto.
- The other tax guides now link to the Trading 212 and Interactive Brokers guides under „Още ръководства“.

### The same share at two brokers, and a changed ISIN

- A file without ISIN (the Revolut statement, E*Trade) is no longer matched with another broker by its ticker
  alone. The check step asks whether it is the same security or another one. Two brokers that give the same ISIN
  are still matched without a question.
- A security whose ISIN changed (for example after a reverse split) no longer stops the calculation: you are asked
  whether it is the same one. Such a split is now read from Trading 212 and Interactive Brokers files.
- A company that changed its ticker can be joined into one security in the check step, and the join can be undone.

### One security bought in two currencies

- A security bought in one currency and later in another (for example in dollars and then in euro) is now
  calculated. Before, it stopped with "different currencies". Appendix 8, Part I shows the cost in the currency of
  the first purchase, and the results list this as an open question. The cost in euro is the same as before.

### Preliminary numbers until the year is over

- Until 31 December 2026 the check and results steps say that the numbers are preliminary: trades and dividends
  until then will change them.
- The holdings are shown as held to date, and the downloaded CSV is named `statementtotax-2026-preliminary.csv`.

### Exchange rates up to 21 December

- The BNB exchange rates shipped with the app had stopped at 11 December, so a trade or dividend in a foreign
  currency after that date stopped the calculation. They now reach 21 December, and the daily update that keeps
  them current works again.

### Clearer results and warnings, and a CSV for Bulgarian Excel

- Each row of Appendix 8, Part I in the form view now shows the ticker under the row number.
- The browser asks before a refresh or a closed tab discards your files and answers.
- Many warnings of the same kind show as one line that opens to list every file and row.
- The downloaded CSV writes decimals with a comma, so a Bulgarian Excel reads the amounts as numbers.

### Safer against other sites

- The tool and the contact form no longer run inside another site's frame. They show a link to open
  StatementToTax on its own instead.

### Stock splits and the order of trades

- A split of a share held at two brokers no longer stops the calculation: each broker's split is checked against
  its own shares.
- A split given twice (by a broker's file and by hand, or by two brokers) is applied once, with a notice. Two
  different ratios for it stop the run.
- Trades from exchanges in different time zones are ordered by the actual moment.
- When a purchase and a sale of the same share have the same date and no time (E*Trade, manual entry), the
  purchase now comes first, so renaming a file can no longer change the result. The results list this as an open
  question.

### Purchases with a fee in another currency

- A purchase whose fee is in another currency than the price (for example a US share bought on a euro Trading 212
  account, with the conversion fee in euro) is now calculated. Before, it stopped with "different currencies".

### Guide pages for Binance and KuCoin

- Two new guides in Bulgarian, [crypto from Binance](https://statementtotax.com/nasoki/binance-kripto/) and
  [crypto from KuCoin](https://statementtotax.com/nasoki/kucoin-kripto/): which files to download, how coin-to-coin
  trades, fees and moves between exchanges are counted under code 5082, and what stops the calculation.

### Fixes for KuCoin numbers and files with the same name

- A KuCoin number written with a decimal comma (`0,5`) now stops the calculation with the file and row. Before,
  it was read as `5`. If you calculated from such a file, run it again.
- Very small KuCoin amounts written like `1E-7` are now read. Before, they were refused.
- Two files with the same name are now kept apart: the second is shown as `name.csv (2)`. Before, rows from the
  two could be mixed up, for example two separate crypto trades asked about as one.

### Crypto from KuCoin (demo)

- Reads KuCoin's exports (spot orders, convert orders, deposits, withdrawals and Earn profit, CSV), with the time
  zone taken from each file's header. Marked "Демо" until checked against real exports.
- Uses the same rules as Binance: one average cost per coin across every exchange, stablecoins at par, fees in KCS
  at their average cost, and moves between KuCoin and other loaded exchanges are not sales.

### Crypto from Binance (demo)

- Reads Binance's Transaction History (CSV). It is marked "Демо" until it is checked against a real export.
- Coin-to-coin trades are sales of the coin given. Trades against a stablecoin (USDT, USDC, FDUSD, EURC, EURI)
  are valued at par and converted at the BNB rate; for any other coin-to-coin trade the check page asks you for
  its euro value, because the tool never takes crypto prices from elsewhere.
- Fees in a third coin (BNB on Binance) leave at their average cost and are added to the trade's
  fee. Network fees reduce the quantity and keep the cost.
- A withdrawal from one exchange and a deposit on another (also Revolut) that match are offered as the same
  coins, so moving coins after Binance left the EU is not counted as a sale. Coins received from outside the
  loaded files no longer stop the run: the check page asks for their cost.
- Manual entry has a new kind, "Крипто", for coins bought before your files start.

### Contact form

- A new page, **Пишете ни** (`/contact/`), lets you write to us through a form, in Bulgarian or English. Name and
  email are optional; leave an email if you want a reply.
- Only the text you type is sent. The form has no file field and cannot see the files loaded into the tool, and
  only this page is allowed to send anything: the tool page still cannot connect outside the site.
- The "Пишете ни" links in the footers now open this page. The email address is still shown there.
- When the message server cannot be reached, the form now says so instead of reporting that you are offline.

### More country suggestions for Japanese shares

- 40 large Japanese companies (carmakers, banks, electronics makers and trading houses) were added to the
  list of well-known companies, so the check page can suggest Japan for them. Before, only Toyota and Sony
  were on it. The country is still only suggested and is set when you accept it.

### Crypto from Revolut

- Reads Revolut's crypto account statement (CSV) next to the stock files.
- Crypto sales and crypto-to-crypto swaps go in **Appendix 5, Table 2, code 5082**. Shares and crypto form one
  tax base, so a loss on one side reduces the tax on the other.
- Weighted-average cost per coin, staking rewards at cost 0 (taxed when sold), token renames followed, and
  transfers to outside wallets shown without being taxed. A transfer in from an outside wallet stops the run,
  because its cost is unknown.
- Crypto held on 31 December is listed for information, and a new guide page explains how to download the
  statement.

### New look and contact link

- The site was restyled with its own colours and fonts, tuned to the NAP portal.
- A contact email link was added to the app and guide footers.

### Daily exchange rates

- A scheduled job fetches the BNB rates every weekday evening and redeploys the site.
- A date the shipped rates do not reach yet now stops the run instead of quietly using an older rate.
- Fonts were trimmed to Latin and Cyrillic only, so pages load faster.

### Interest income (Appendix 6 and 9)

- Broker interest from Trading 212 and Interactive Brokers is declared in Appendix 6, Part I (code 603), with
  the credit for foreign tax in Appendix 9, Part II.

### Trading 212 and Interactive Brokers (demo)

- New readers for the Trading 212 history export and the Interactive Brokers Activity Statement (both CSV).
- Marked "Демо" until they are checked against more real exports.

### Safety, offline use and guide pages

- A service worker keeps the pages, rates and fonts on the device, so the tool works with the network off.
- A page in Bulgarian explains what happens to the files and how to check that nothing is sent.
- The first page explains what the site is for.
- Plain-HTML guide pages in Bulgarian under `/nasoki/` answer common tax-return questions: per broker,
  Appendix 5, Appendix 8, the BNB rate and file safety.
- Better titles and link previews for search engines and social sharing.
- Cookie-free Cloudflare Web Analytics counts page views. It never sees the files.

### Issuer countries and year-end holdings

- The tool suggests the issuer country of each share, from a built-in list of well-known issuers.
- Country answers stay visible and can be changed at any time, with a search, including directly in the
  year-end holdings table, which shows where each country came from.
- The app explains that the full trading history is needed and shows the holdings on 31 December
  (Appendix 8, Part I).

### E\*Trade / Morgan Stanley at Work

- Reads the Benefit History and Gains & Losses exports (Excel) with a small built-in .xlsx reader.
- RSU cost from the vest-date value, ESPP cost from the price paid plus the taxed discount.
- A history start date, and stock splits entered by hand.

### Results as the filled-in return

- Results are shown as the pages of the official NAP form, with a copy button on every value and an
  explanation of each number.
- A before-you-start checklist built from the user's own results, with drawings showing where to tick on the
  form.
- A built-in example with made-up data ("Разгледайте пример").
- Revolut automatic currency exchange rows are now read.

### Manual entry

- A form for holdings without a broker file (for example bank funds): lots, sales and dividends.

### Revolut and the first version of the app

- Revolut reader for the account statement and the P&L statement (CSV).
- A step-by-step wizard: pick the broker, add the files, check them, see the results.

### Calculation engine

- Bulgarian rules for tax year 2026: weighted-average cost across brokers, the BNB rate of each event's Sofia
  date, pre-2026 amounts through leva at 1.95583, Appendix 5 (sales) and Appendix 8 (holdings and dividends
  with the foreign tax credit).
- BNB exchange rates from 2007 ship with the app.
- Any row the tool does not fully understand stops the calculation; unsettled legal points are listed openly.

### Project setup

- TypeScript, React, Vite and Vitest, with CI and deployment to GitHub Pages at statementtotax.com.
