import type { Messages } from './bg';

export const en: Messages = {
  app: {
    name: 'StatementToTax',
    taxYearLabel: 'Tax year {year} · Bulgaria',
    privacyBadge: 'Your files never leave your device',
    languageSwitchLabel: 'Language',
  },
  framed: {
    text: 'Another site is showing StatementToTax inside its own page. For your safety the tool does not run like this.',
    open: 'Open StatementToTax in a new tab',
  },
  home: {
    title: 'From broker statement to the Bulgarian tax return',
    lead: 'Help with declaring shares, dividends and crypto in Bulgaria: upload your broker files and see exactly what to enter in Appendix 5 and Appendix 8 on the NAP portal, field by field.',
    free: 'Free, with no sign-up.',
  },
  issues: {
    'crypto-transfer-in':
      'Received {quantity} {coin} on {date} from outside (not from a file you uploaded). Their acquisition cost is not known and the tool does not take it as 0. Upload the file of the exchange or wallet they came from too, or enter their cost in euro on the Check step.',
    'crypto-not-valued':
      'An amount in coins ({quantity} {coin}) on {date} has no value in euro. The calculation stopped, because the tool does not use crypto prices from other sources.',
    'crypto-same-coin-trade':
      'A trade where the same coin ({coin}) is both given and received. This is not a known kind of trade; the calculation stopped. Check the row in the file.',
    'binance-operation-not-supported':
      'The Binance operation "{operation}" is not supported (for example margin, futures, loans, P2P or a new operation). The calculation stopped so that you do not get a wrong amount. If you need it, tell us, without sending the file.',
    'binance-trade-ambiguous':
      'At {time} (UTC) there are several trades in the same second, or a row that cannot be tied to a trade. The Binance file has no trade id, so they cannot be split without guessing. The calculation stopped.',
    'binance-transfer-unbalanced':
      'The internal move of {coin} at {time} (UTC) between Binance accounts (Spot, Funding, Earn) does not add up to zero. The calculation stopped; check that the file is complete.',
    'binance-duplicate-rows':
      '{count} rows appear in more than one Binance file (overlapping periods) and were counted once.',
    'kucoin-file-not-supported':
      'The file {file} is from KuCoin but covers margin or futures, which are not supported. The calculation stopped.',
    'kucoin-time-zone-missing':
      'The column "{column}" in the KuCoin file has no time zone. Download the file again; KuCoin writes the chosen zone in the header, for example "Time(UTC+02:00)".',
    'kucoin-status':
      'Unknown status "{status}" on a KuCoin row. The calculation stopped so that an unfinished operation is not counted.',
    'kucoin-duplicate-conflict':
      'Operation {id} appears in two KuCoin files with different content. The calculation stopped; download the files again.',
    'unsupported-tax-year': 'Tax year {year} is not supported. This version supports tax year 2026 only.',
    'unsupported-event-type':
      'An event of type {type} is not calculated yet. The calculation was stopped so that you do not get a wrong amount. Check the row in the file and handle this case by hand, ideally with an accountant.',
    'event-needs-review':
      'This row needs a review (reason: {reason}). The calculation was stopped until the reason is resolved.',
    'holding-negative':
      'On {date} you sell {instrument}, but according to the files you hold only {quantity} before the sale. The files probably do not cover the whole history since the first purchase. Upload the full "All time" statement from every broker where you bought this security. Or add the missing purchase from "Manual entry". If a company changed its ticker, join the two tickers below.',
    'split-mismatch':
      'Split of {instrument}: the event expects {expected} shares before the split, but the files give {actual}. Part of the history is probably missing; upload the full statement for the whole period. If you entered shares by hand, enter the split by hand too.',
    'split-conflict':
      'The split of {instrument} around {date} is given with different ratios (in different files or entered by hand). Check which one is right and correct or remove the one you entered.',
    'split-counted-once':
      'The split of {instrument} ({date}) is given {count} times (in different files or entered by hand). It is applied only once.',
    'missing-rate':
      'There is no BNB rate for {currency} on {date} (nor in the 10 days before). Update the rate data or check the date and currency of the row.',
    'rates-not-yet-loaded':
      'The BNB rates for {currency} in the app reach {through}, and the row is from {date}. The rate for that date is not loaded yet. Try again once the app is updated with newer rates.',
    'missing-field':
      'The field "{field}" is missing or invalid in the row. Check the file and upload it again.',
    'missing-country':
      'The issuer country is missing for {instrument}. It is required for Appendix 8. Add the country to continue.',
    'event-after-tax-year': 'An event dated {date} is after the end of the tax year and was skipped.',
    'file-is-pdf':
      'The file {file} is a PDF. PDF files cannot be read. Download the CSV or Excel file described in step 1 for your broker.',
    'file-not-recognized':
      "The file {file} was not recognised. Only CSV files (UTF-8 text) and Excel files (.xlsx) in the format of the supported brokers' statements are supported. Download the statement again and do not edit it.",
    'file-duplicate': 'The file {file} was uploaded more than once. The repeat was skipped.',
    'header-mismatch':
      'The header row of the file {file} does not match the expected format (missing: {missing}; unexpected: {unexpected}). Download the statement from the broker again and do not edit it.',
    'unknown-row-type':
      'Unknown row type "{type}". The calculation was stopped so that you do not get a wrong amount. Check the row in the file and handle this case by hand, ideally with an accountant.',
    'invalid-value':
      'Invalid value "{value}" in column "{column}". Check the row in the file and upload the file again without editing it.',
    'revolut-multiple-statements':
      'Several Revolut account statements were uploaded. Statements have no unique transaction ids, so overlapping periods cannot be merged safely. Upload one statement for the whole period ("All time").',
    'revolut-pnl-missing':
      'There are dividends in the tax year, but the Revolut "Profit and loss" statement (CSV) is missing. It is needed for the gross amount and the tax withheld. Download it for the tax year and upload it.',
    'revolut-statement-missing':
      '{file} is a Profit and loss statement, but the Revolut account statement (CSV, "All time") is missing. Without it, sales and holdings cannot be calculated. Upload it too.',
    'revolut-dividend-unmatched':
      'The dividend of {symbol} on {date} was not found in the "Profit and loss" statement (or was found more than once). Upload the "Profit and loss" statement for the whole tax year.',
    'revolut-dividend-mismatch':
      'Dividend of {symbol} on {date}: the net amount in the account statement ({statementNet}) differs from the one in "Profit and loss" ({pnlNet}). Check the files and download them again.',
    'revolut-tax-correction':
      'A dividend tax correction for {symbol} of {amount} has no opposite row that cancels it. The calculation was stopped so that you do not get a wrong amount. Check the row and handle the case by hand, ideally with an accountant.',
    'etrade-gl-collapsed':
      'The file {file} is the collapsed Gains & Losses. Download it with Download Expanded.',
    'etrade-gl-missing':
      'The Benefit History shows sales in the tax year, but the Gains & Losses (expanded) for that year is missing. The sale amounts are taken from it.',
    'etrade-benefit-history-missing':
      'A Gains & Losses file was uploaded without a Benefit History. The Benefit History is needed too: every acquisition of shares comes from it.',
    'etrade-multiple-benefit-histories': 'Two Benefit History files were uploaded. Keep only the newest one.',
    'etrade-sales-mismatch':
      'For {symbol}, the Benefit History shows {history} shares sold in the year, but Gains & Losses shows {gains}. Check that the files are for the same account and year.',
    'etrade-vest-price-missing':
      'The price on the vest day is missing for grant {grant} of {date}. Also upload the Gains & Losses (expanded) of a year in which shares from this vest were sold.',
    'etrade-other-shares':
      '{quantity} shares of {symbol} from {date} are not from a plan (ESPP or RSU) and are not read from the file. Enter them by hand with their acquisition cost.',
    'etrade-sheet-ignored': 'The sheet "{sheet}" in the file was not recognised and was not read.',
    't212-unknown-column':
      'The file {file} has a column "{column}" with values that is not read. It may hold a fee or a tax, so the calculation is stopped. If Trading 212 changed its format, tell us.',
    't212-dividend-not-supported':
      'The row "{kind}" is not an ordinary dividend and it is not clear how it is declared in Appendix 8. The calculation is stopped. Enter this case by hand with the help of an accountant.',
    't212-mixed-fee-currencies':
      'The fees of the row are in different currencies ({currencies}). They cannot be added without the broker rate, which is never used. The calculation is stopped; enter this trade by hand.',
    't212-dividend-tax-currency':
      'The tax withheld for {symbol} is in another currency than the dividend. They cannot be added without the broker rate, which is never used. The calculation is stopped; enter this dividend by hand.',
    't212-dividend-mismatch':
      'For {symbol}, the gross dividend ({gross}) minus the tax ({tax}) does not match the amount received ({total}). The calculation is stopped so that you do not get a wrong amount. Check the row in the file.',
    't212-split-unpaired':
      'The share-count change (split) row of {symbol} has no pair (close and open) or is not in a known form. The calculation is stopped; check the file.',
    't212-history-may-be-partial':
      'The Trading 212 files start on {date} with an operation other than a deposit. Earlier history is probably missing. Also download the files of the previous years, otherwise Appendix 8, Part I may miss shares bought earlier.',
    'ibkr-section-not-supported':
      'The statement has a section "{section}" that is not read. The calculation is stopped so that nothing is missed. If the section holds trades or income, enter them by hand.',
    'ibkr-asset-not-supported':
      'The row is for an asset of type "{category}" (not ordinary shares or ETFs) and is not supported. The calculation is stopped; enter this case by hand with the help of an accountant.',
    'ibkr-trade-code':
      'The trade has the code "{code}" (for example option exercise, liquidation or correction), which is not supported. The calculation is stopped; enter this trade by hand.',
    'ibkr-dividend-not-supported':
      'The row "{description}" is not an ordinary cash dividend (for example a payment in lieu or a return of capital). The calculation is stopped; enter this case by hand.',
    'ibkr-dividend-negative':
      'The dividends of {symbol} on this date add up to a negative amount ({amount}), probably a correction from another period. The calculation is stopped; check the statements.',
    'ibkr-tax-unmatched':
      'The tax withheld for {symbol} on {date} ({amount}) has no dividend on the same date. The calculation is stopped so that you do not get a wrong tax credit. Check the statements.',
    'ibkr-interest-tax-unmatched':
      'The tax withheld on interest of {date} ({amount} {currency}) has no interest of the same date and currency. The calculation is stopped so that you do not get a wrong tax credit. Check the statements.',
    'ibkr-corporate-action':
      'The corporate action "{description}" is not a plain split and is not supported. The calculation is stopped; enter the affected shares by hand.',
    'ibkr-positions-mismatch':
      'According to the statement {statement}, you hold a different number of {symbol} than the trades in the files give ({expected}). A statement of an earlier year is probably missing. Upload the statements of all years since the account was opened.',
    'ibkr-overlapping-statements':
      'The periods of two statements overlap ({first} and {second}). The calculation is stopped so that trades are not counted twice. Upload statements for separate periods.',
    'ibkr-statement-gap':
      'There is a period without data between the statements: from {from} to {to}. The trades in it are missing. Also download the statement for that period.',
    'ibkr-statement-ends-early':
      'The last Interactive Brokers statement ends on {date}, before the end of the tax year. Trades after that date are not included.',
    'history-start-applied':
      'The {broker} rows before {date} were not read ({count} rows) because you chose a start of the history. Shares acquired before this date and still held: add them from "Manual entry → Purchase", otherwise they will not be in Appendix 8, Part I.',
    'revolut-statement-may-be-partial':
      'The Revolut statement starts on {date} with an operation other than a cash top-up. It may not cover the whole period. If your account is older, download it for "All time", otherwise Appendix 8, Part I may miss shares bought earlier.',
    'etrade-history-may-be-partial':
      'Gains & Losses has a sale of shares acquired on {date}, but Benefit History starts later. The Benefit History file is probably incomplete. Download it again ("Download Expanded"), otherwise Appendix 8, Part I may be incomplete.',
    'country-conflict':
      'Different countries are given for {symbol}: {countries}. Check your manual entries and files and keep one country.',
    'instrument-conflict':
      '{symbol} has two ISINs ({isins}) in the files of {broker}, and some rows have no ISIN, so it is not known which security they belong to. Choose above that it is the same security, or enter these shares by hand with a history start date.',
    'broker-limit':
      'The free version supports at most {limit} brokers at a time. Remove the files of one of the brokers.',
    'revolut-crypto-time-near-midnight':
      'The Revolut file has no time zone. The times were read as UTC. For {count} rows the other possible reading (the times are already local) gives another tax year or another BNB rate; the first is on {date}, {time}. Check them.',
  },
  openQuestions: {
    'crypto-trade-value': {
      title: 'Euro value of a coin-to-coin trade',
      explanation:
        'In a swap the sale price is the value of the coin received on the day of the trade (Art. 33(5) and (6) of the Personal Income Tax Act). When neither side is a currency or a stablecoin, the file gives only quantities. The tool does not take crypto prices from other sources. The same applies to the cost of coins received from outside.',
      defaultChoice:
        'You enter the euro value on the Check step, one per trade; it is split between the coins involved in proportion to the quantities in the file.',
    },
    'crypto-stablecoin-par': {
      title: 'Stablecoins (USDT, USDC, FDUSD, EURC, EURI) at par',
      explanation:
        'Most exchange trades are against a stablecoin. Its market price can drift a little from 1 dollar or 1 euro (for example USDC in March 2023). Another reading: the value is taken at the market price on the day of the trade.',
      defaultChoice:
        '1 USDT, USDC or FDUSD = 1 US dollar, and 1 EURC or EURI = 1 euro; dollars are converted to euro at the BNB rate of the day.',
    },
    'crypto-fee-coin': {
      title: 'Fee paid in a third coin (BNB (coin), KCS)',
      explanation:
        'Binance and KuCoin can take the fee in their own coin. There is no guidance on whether this is a sale of that coin. Another reading: the fee coins count as sold at their market value.',
      defaultChoice:
        'The fee coins leave the holding at their average cost, and that cost is added to the trade fee; there is no gain or loss on them.',
    },
    'crypto-network-fee': {
      title: 'Network fee when sending crypto',
      explanation:
        'When coins are sent to another wallet, part of them goes to a network fee. There is no guidance on whether the cost of those coins stays with the rest or is lost.',
      defaultChoice: 'The quantity goes down and the acquisition cost stays with the remaining coins.',
    },
    'same-day-order': {
      title: 'A purchase and a sale on the same day without a time',
      explanation:
        'Some files (for example from E*Trade) and manual entries give only the date. Which came first is then unknown, and it can change the average cost of the shares sold.',
      defaultChoice: 'The purchases of the day come before the sales and count in the average cost.',
    },
    'crypto-transfer-match': {
      title: 'Coins moved between your accounts on different exchanges',
      explanation:
        'A withdrawal from one exchange and a deposit on another that match by coin, quantity and time are probably the same coins. The files do not say so for certain.',
      defaultChoice:
        'You decide for each pair; "Same coins" is preselected: not a sale, and the cost stays in the common average cost.',
    },
    'leva-cost-rounding': {
      title: 'Rounding of costs paid before 2026',
      explanation:
        'Purchases before 2026 are converted to leva at the BNB rate of the purchase day and then to euro at 1.95583. No source settles whether rounding to stotinki is done for each purchase separately or only on the total.',
      defaultChoice:
        "Each purchase's leva amount is rounded to stotinki; the euro amount is kept exact until the final figure.",
    },
    'no-rate-day': {
      title: 'Days without a BNB rate',
      explanation:
        'There is no rule for weekends and holidays, when BNB publishes no rate. On some Bulgarian holidays (for example 3 March or 6 May) the European Central Bank publishes a rate and BNB does not. The law (Art. 10(3) of the Personal Income Tax Act) refers to the BNB rate, so the tool does not use the ECB rate.',
      defaultChoice: 'The last rate published before that day is used.',
    },
    'vmware-broadcom-exchange': {
      title: 'VMware to Broadcom exchange (November 2023)',
      explanation:
        'How the exchange of VMware shares for Broadcom shares and cash sets the cost of the Broadcom shares is a question for an accountant.',
      defaultChoice: 'You enter the acquisition cost yourself; the tool does not calculate it.',
    },
    'app8-part1-grouping': {
      title: 'A holding bought in several purchases in Appendix 8, Part I',
      explanation:
        'A holding bought in several purchases can be declared as one row or as one row per purchase.',
      defaultChoice: 'One row with the date of the first purchase and the total weighted-average cost.',
    },
    'etf-in-appendix8': {
      title: 'ETFs in Appendix 8, Part I',
      explanation:
        'NAP has not ruled whether every ETF is declared in Part I. It depends on the legal form of the fund.',
      defaultChoice: 'ETFs are listed.',
    },
    'sale-fees': {
      title: 'Fees paid on a sale',
      explanation: 'There is no explicit guidance on how fees paid on a sale are treated.',
      defaultChoice: 'Fees reduce the sale price, i.e. the sale price is after fees.',
    },
    'fee-other-currency': {
      title: 'A fee in another currency than the price',
      explanation:
        'There is no explicit guidance on how Appendix 8 shows the cost in the original currency when the fee was charged in another currency. The cost in euro is not affected: it uses the fee as charged.',
      defaultChoice:
        'The fee is converted into the currency of the price at the BNB rates of the purchase day and added to the cost in that currency.',
    },
    'mixed-currency-cost': {
      title: 'One security bought in different currencies',
      explanation:
        'Appendix 8, Part I asks for the cost "in the respective currency", but says nothing about purchases in different currencies. The cost in euro does not change: it is the sum of the purchases, each converted on its own day. Another reading: a separate row for each currency.',
      defaultChoice:
        'One row in the currency of the first purchase; purchases in another currency are converted into it at the BNB rates of the day of the purchase.',
    },
    'employee-share-cost': {
      title: 'Cost of RSU and ESPP shares',
      explanation:
        'According to secondary sources, the cost of RSU and ESPP shares is their market value on the day you received them. No NAP opinion confirms this.',
      defaultChoice: 'The fair market value (FMV) on the acquisition day is used.',
    },
    'revolut-dividend-gross': {
      title: 'Gross Revolut dividend in another currency',
      explanation:
        'When the "Profit and loss" statement is in another currency (for example euro) and the dividend was paid in its original currency (for example dollars), the gross amount and the tax withheld are not given in the original currency. No source says how to derive them.',
      defaultChoice:
        'The withholding percentage from "Profit and loss" is applied to the net amount in the original currency; the conversion to euro uses the BNB rate, not Revolut\'s.',
    },
    'broker-interest-taxable': {
      title: 'Broker interest: is it taxable?',
      explanation:
        'Interest on bank deposits in banks of the EU and EEA is exempt from tax (Art. 13(1) item 8 of the Personal Income Tax Act). A broker is not a bank, and it is not clear whether your money with it is a bank deposit in your name. There is no NAP opinion.',
      defaultChoice: 'The broker interest is taxable and is declared with code 603 in Appendix No. 6.',
    },
    'lending-interest-code': {
      title: 'Income from lending shares',
      explanation:
        'The broker may lend your shares and pay you for it (Trading 212 "Lending interest", IBKR "Stock Yield Enhancement Program"). According to secondary sources this is interest, but there is no NAP opinion. Another reading is possible: "other income" with code 606.',
      defaultChoice: 'The income is declared as interest with code 603 in Appendix No. 6.',
    },
    'interest-credit-cap': {
      title: 'Tax credit for tax withheld on interest',
      explanation:
        'The credit recognised is at most the Bulgarian tax on the same income (10%). It is not clear whether it is also limited to the rate of the double taxation treaty with the country concerned: the broker may withhold more (for example 20%) than the treaty allows.',
      defaultChoice:
        'The credit is the smaller of the tax withheld and 10% of the interest. The treaty rate is not applied.',
    },
    'crypto-rewards': {
      title: 'Crypto rewards (staking, Learn)',
      explanation:
        'Two readings are published: (a) income on the day of receipt (10% of the euro value, Appendix 6, code 606), the value becoming the acquisition cost; (b) not income on receipt, the coins enter at cost 0 and are taxed in full when sold. There is no NAP opinion. The Revolut file gives no value for rewards.',
      defaultChoice: 'The coins enter at acquisition cost 0 and are taxed in full when sold.',
    },
    'crypto-holdings-declaration': {
      title: 'Crypto on 31 December: is it declared?',
      explanation:
        'According to secondary sources crypto holdings are not declared in the annual return: Appendix 8, Part I is for shares and units in foreign entities. From 2026 crypto providers (such as Revolut) report sales, swaps and balances to the tax authorities (DAC8), so NAP will be able to compare with your return.',
      defaultChoice: 'Crypto holdings are not declared; they are shown for your information only.',
    },
    'crypto-cost-method': {
      title: 'Cost method for crypto',
      explanation:
        'The law speaks of a weighted-average price of securities of the same issuer. Crypto assets usually have no issuer, so advisers apply the rule by analogy. No other method is published.',
      defaultChoice: 'Weighted-average cost per coin, across all wallets and exchanges.',
    },
    'crypto-transfer-out': {
      title: 'Crypto sent to another wallet',
      explanation:
        'Sending coins to your own wallet is not a sale. If it was a payment or a gift, it is a sale that you must add yourself. The file does not show which one it was.',
      defaultChoice:
        'The transfer is not a sale and is not taxed; the coins leave the holding at their average cost.',
    },
    'crypto-token-migration': {
      title: 'A token that changed its name (for example MATIC → POL)',
      explanation:
        'When a project renames and migrates its token, Revolut shows a purchase of the new one and a sale of the old one in the same second. The file does not say whether it was a migration or a swap. A swap is a taxable sale.',
      defaultChoice:
        'You decide for each pair; "Rename" is preselected: the quantity and cost move to the new token, with no sale.',
    },
    'creator-income-kind': {
      title: 'What kind of income are the Facebook/Instagram payouts?',
      explanation:
        "According to NAP this depends on the facts of each case, and its published answers differ: a service (freelance activity, code 306, or a non-employment contract, code 307), a copyright fee (code 304), income from ads shown on the profile (code 606) or a trader's activity (Appendix 2). The expenses and the tax depend on the kind.",
      defaultChoice:
        'You choose the kind on the Check step, one for each monetization tool. The tool does not suggest it.',
    },
    'payout-amount': {
      title: 'Which amount is declared for a Meta payout?',
      explanation:
        'The bank or PayPal may take a fee and exchange the currency, so the amount that arrives may differ from the amount paid. Another reading: the amount received is declared.',
      defaultChoice:
        'You enter what Meta paid, in its currency, before fees and exchange; it is converted to euro at the BNB rate of the day the money arrived.',
    },
  },
  payoutTools: {
    'content-monetization': 'Content Monetization',
    stars: 'Stars',
    subscriptions: 'Subscriptions',
    other: 'Other (for example bonuses)',
  },
  brokers: {
    binance: {
      name: 'Binance',
      files: 'Transaction History (CSV), crypto',
      howTo: [
        'Log in to Binance → Wallet → Overview → Transaction History → Export (Generate all statements).',
        'Choose the type "Transaction History" for all accounts, format CSV. Binance limits the period of one file (about a year), so download one file per year since your first crypto purchase.',
        'Upload all files at once. Repeated rows from overlapping periods are counted once.',
        'If you sent coins to another exchange (for example after Binance left the EU in July 2026), upload its files too: then the transfer is not counted as a sale.',
        'Do not open or edit the files before uploading.',
      ],
    },
    kucoin: {
      name: 'KuCoin',
      files: 'Orders, convert, deposits, withdrawals and Earn (CSV), crypto',
      howTo: [
        'From the KuCoin website only (not the app): Orders → Export.',
        'Download separately: Spot Orders → Filled Orders, Convert Orders, Deposit History, Withdrawal History and Earn → Profit History. Format CSV, time zone UTC+02:00 or UTC (any zone works).',
        'One file covers at most a year: download every year since your first purchase. Ready files are under Recent Exports.',
        'If KuCoin no longer has the oldest years, enter what you held on the first day of the files through "Manual entry → Purchase" with the kind "Crypto".',
        'Do not open or edit the files before uploading.',
      ],
    },
    revolut: {
      name: 'Revolut',
      files: 'Account statement (CSV), Profit and loss (CSV) and the crypto statement (CSV)',
      howTo: [
        'In the Revolut app open Invest → More → Documents → Stocks.',
        'Choose your account and "Account statement", format CSV, period "All time" (from the opening of the account).',
        'Again in Documents → Stocks choose "Profit and loss", format CSV, for the tax year.',
        'Do not open or edit the files before uploading them.',
        'For crypto: in Revolut open Crypto → More → Documents, choose "Account statement", format CSV and period "All time" (from your first crypto purchase). Alternatively: profile → Documents and statements → Crypto.',
      ],
    },
    etrade: {
      name: 'E*Trade',
      files: 'Benefit History and Gains & Losses, expanded (Excel)',
      howTo: [
        'Sign in to E*Trade (Morgan Stanley at Work) → Stock Plan → My Account → Benefit History → Download → Download Expanded. Benefit History contains the whole history of your plans (RSU and ESPP) from the start.',
        'Then My Account → Gains & Losses → choose the tax year → Download → Download Expanded. If you sold shares in earlier years, download those files too: they give the price on the day the shares were acquired (vest). Gains & Losses contains only the shares you sold, so Benefit History is required.',
        'Dividends from E*Trade are not in these files. Enter them by hand (Manual entry → dividend) from the monthly statements or the 1042-S form.',
        'Also check the statements for income on uninvested cash. If the row is a “Dividend” from a money market fund, enter it by hand as a dividend. If it is “Interest”, the tool does not read it from E*Trade: declare it separately (Appendix 6, code 603).',
        'Shares received outside the plans (for example in a merger or share exchange): enter them by hand with their acquisition cost.',
        'Do not open or edit the files before uploading.',
      ],
    },
    trading212: {
      name: 'Trading 212',
      files: 'Account history (CSV)',
      howTo: [
        'In the Trading 212 app or website open History → the download (Export) button.',
        'Select all kinds of operations (orders, dividends, transactions, interest) and a period of up to 12 months. Trading 212 does not allow a longer period, so download one file for each year since the account was opened.',
        'Upload all the files at once. Repeated rows are counted once.',
        'Do not open or edit the files before uploading.',
      ],
    },
    ibkr: {
      name: 'Interactive Brokers',
      files: 'Activity Statement (CSV), one per year',
      howTo: [
        'Log in to the IBKR portal → Performance & Reports → Statements → Activity.',
        'Choose the period Annual and the format CSV. Download one file for each year since the account was opened, including the tax year.',
        'Flex Query and PDF files are not read. An Activity Statement in CSV format is needed.',
        'Do not open or edit the files before uploading.',
      ],
    },
    manual: {
      name: 'Manual entry',
      files: 'DSK funds, Facebook/Instagram payouts and others without a file',
    },
  },
  steps: {
    broker: 'Broker',
    files: 'Files',
    check: 'Check',
    results: 'Result',
    navLabel: 'Steps',
  },
  nav: { back: 'Back', next: 'Next', downloadCsv: 'Download CSV', startOver: 'Start over' },
  intro: {
    label: 'What this site is for',
    whoTitle: 'Who it is for.',
    whoText: 'Bulgarian tax residents with shares, ETFs or crypto at {brokers}. More brokers soon.',
    whatTitle: 'What you get.',
    whatText:
      'The numbers for Appendix 5 and 8 of the annual return at NAP, field by field, each one explained.',
    safeTitle: 'Private.',
    safeText: 'Your files never leave your browser.',
    safeLink: 'How your files stay safe',
    guidesLink: 'Guides',
  },
  brokerPick: {
    title: 'Which broker are your statements from?',
    lead: 'Choose the broker. We will show you exactly which files to download.',
    selected: '✓ Selected',
    select: 'Select',
    soon: 'Soon',
    otherBroker: 'Another broker?',
    tellUs: 'Tell us',
    limitReached: 'You have reached the limit of {limit} broker(s).',
    demo: 'Demo',
    demoHint: 'Not yet checked with real files',
  },
  historyStart: {
    title: 'Start of the history (optional)',
    hint: "If your shares changed their name or company (a merger, a share exchange), the old rows in the file carry today's ticker but the old quantities and prices. Choose the date of the change: older rows will not be read, and the shares you held then should be entered by hand as a purchase at the agreed price.",
    label: 'Read the rows from the date',
    remove: 'Remove',
    errorTooLate: 'The date must be before 1 January {year}.',
  },
  restored: {
    text: 'Your answers from the "Check" step were kept in this browser tab. Files and manual entries are not kept: add them again and the answers will be applied.',
    clear: 'Delete the answers',
  },
  upload: {
    howToTitle: 'How to download the files from {broker}',
    demoTitle: '{broker}: demo version',
    demoText:
      "Reading {broker} files is built from the format description and has only been checked with invented sample files, not real statements. Compare the result with the broker's statement before you enter it in the return. If something does not match or the calculation stops, tell us (without sending us the file).",
    historyTitle: 'The whole history is needed',
    historyText:
      'Appendix 8, Part I declares every share you hold on 31 December, including those bought in earlier years. So upload the statements for the whole period, from the first purchase. Shares from closed accounts or from brokers without a file: add them with "Manual entry → Purchase".',
    title: 'Upload your files',
    lead: 'The files are read only in this browser. Nothing is sent anywhere; you can turn the internet off and check.',
    dropHere: 'Drop the files here',
    or: 'or',
    choose: 'choose from your computer',
    formats: 'CSV, XLSX',
    remove: 'Remove',
    rows: '{count} rows',
    status: {
      recognized: 'Recognised',
      duplicate: 'Duplicate file · skipped',
      pdf: 'PDF · cannot be read',
      unrecognized: 'Not recognised',
    },
  },
  yearNotice: {
    title: '{year} is not over yet',
    text: 'These are preliminary figures as of today. Trades and dividends until 31 December will change them. After 31.12.{year}, download the files again and run the calculation again before you fill in the return.',
  },
  check: {
    title: 'Check before calculating',
    lead: 'We calculate nothing until every row is understood.',
    calculating: 'Calculating…',
    failed: 'The calculation failed: {message}',
    blockedTitle: 'The calculation was stopped: {count} problem(s)',
    where: '{file}, row {row}',
    whereManual: 'Entered by hand, entry {row}',
    similarWarnings: '{count} more warnings like this (show)',
    countriesTitle: 'Which country is the issuer or the payer in?',
    countriesLead:
      'The files do not contain the country for these securities or for the payer of the interest (the broker). Appendix 8 and Appendix 9 need it. Where there is a suggestion, it comes from public data: check it.',
    acceptSuggestions: 'Accept the suggestions',
    suggestion: 'Suggestion: {country} ({source})',
    suggestionSources: {
      sec: 'SEC register (country of incorporation)',
      list: 'list of well-known companies',
      isin: 'ISIN',
    },
    chooseCountry: 'Choose a country',
    allGood: 'Every row was understood. You can continue to the result.',
    holdingsTitle: 'Shares on 31.12.{year}',
    holdingsTitleToDate: 'Shares to date ({date})',
    holdingsMissing: 'Is something missing? Add the purchase from "Manual entry" in the "Files" step.',
    addMissing: 'Go to the files',
    countryChosen: '(chosen by you)',
    countryFromFiles: '(from the files)',
    noHoldings: 'On 31.12.{year} you hold no shares according to the files.',
    noHoldingsToDate: 'To date ({date}) you hold no shares according to the files.',
    holdingsColumns: {
      instrument: 'Security',
      quantity: 'Quantity',
      years: 'Bought in',
      country: 'Country',
    },
    warningsTitle: 'Notes',
    securitiesTitle: 'Is it the same security?',
    securitiesLead:
      'Shares from different brokers are calculated together only if they are the same security. The files do not show this for certain for these tickers. The calculation does not continue until you confirm.',
    securityRef: '{symbol} from {brokers}',
    securityRefIsin: '{symbol} from {brokers} (ISIN {isin})',
    securitySubjectNoIsin: '{symbol} from {brokers}: the file gives no ISIN',
    securitySubjectIsin: '{symbol} from {brokers} has ISIN {isin}',
    securitySame: 'The same as {target}',
    securitySameNewIsin:
      'The same security as {target}, with a changed ISIN (for example after a reverse split or a conversion)',
    securitySeparate: 'Another security, calculated separately',
    joinSummary: 'One company under two tickers?',
    joinText:
      'If a company changed its ticker and the files show it under two names, join them so that they are calculated together. If the number of shares also changed and the files have no split, add it from "Manual entry".',
    joinFirst: 'One name',
    joinSecond: 'The other name',
    joinChoose: 'Choose',
    joinButton: 'Join',
    joinedTitle: 'Joined by you',
    joinedPair: '{first} and {second}',
    joinRemove: 'Remove',
    migrationsTitle: 'Token rename or swap?',
    migrationsLead:
      'These pairs (a purchase of one token and a sale of another in the same second, with no fee) look like a token changing its name. Decide for each pair. The calculation does not continue until you confirm.',
    migrationPair: '{date}: {fromQuantity} {from} → {toQuantity} {to}',
    migrationRename: 'Rename: the same coin under a new name, no sale',
    migrationSwap: 'Swap: a sale of {from} (taxable)',
    migrationConfirm: 'Confirm choices',
    transfersTitle: 'Moves between your own accounts?',
    transfersLead:
      'These withdrawals and deposits in different files match by coin, quantity and time. If they are the same coins, this is not a sale. Decide for each pair. The calculation waits until you confirm.',
    transferPair: '{outQuantity} {coin} sent ({from}) → {inQuantity} {coin} received ({to})',
    transferSame: 'Same coins, my own move (the difference is a network fee)',
    transferSeparate: 'Separate operations (the withdrawal is not a sale, and the deposit needs a cost)',
    valuesTitle: 'Euro values the files do not give',
    valuesLead:
      'The tool does not take crypto prices from other sources. Enter the value in euro: for a swap, what the coin received was worth on the day of the trade (for example from the exchange history); for coins received from outside, what you paid for them.',
    valueTrade: '{date}: swap {given} → {received}. Value in euro:',
    valueDeposit: '{date}: received {received} from outside. Acquisition cost in euro:',
    valueInvalid: 'Enter an amount, e.g. 123.45.',
    payoutsTitle: 'What kind of income are the Facebook/Instagram payouts?',
    payoutsLead:
      'The tool does not choose for you: it depends on your own facts. Choose one kind for each monetization tool. The calculation waits until you answer. If you are not sure, ask an accountant.',
    payoutsBrochure: "NAP's brochure for influencers (PDF, in Bulgarian)",
    payoutQuestion: '{tool} · payouts: {count}',
    payoutKinds: {
      freelance: {
        label: 'Freelance activity (code 306)',
        when: 'You are registered as a self-employed professional and are paid for a service, and the activity is not organised as a business.',
      },
      contract: {
        label: 'Non-employment contract (code 307)',
        when: 'The service is one-off or occasional and you have no registration for it.',
      },
      copyright: {
        label: 'Copyright fee (code 304)',
        when: 'You are paid for rights over your own copyrighted content (copyright or licence fees).',
      },
      ads: {
        label: 'Income from ads, "other income" (code 606)',
        when: 'The money is from ads shown on your profile and the activity is not organised as a business.',
      },
      business: {
        label: "Trader's activity (Appendix 2)",
        when: 'The activity is systematic and organised for profit, even without a registered business.',
      },
    },
  },
  countries: {
    common: 'Most common',
    all: 'All countries',
    clear: 'Clear',
    noMatch: 'No match',
  },
  results: {
    countriesChosen: 'Countries you chose',
    cryptoHoldingsTitle: 'Crypto on 31.12.{year}',
    cryptoHoldingsTitleToDate: 'Crypto to date ({date})',
    cryptoHoldingsNote: 'For your information. Not entered in the return (see the open question below).',
    cryptoHoldingsColumns: {
      coin: 'Coin',
      quantity: 'Quantity',
      average: 'Average cost (€)',
      cost: 'Total cost (€)',
    },
    cryptoTransfersTitle: 'Crypto sent to other wallets',
    cryptoTransfersLead:
      'These are not sales and are not in the return. If one was a payment or a gift, add it yourself as a sale.',
    cryptoTransferLine: '{date} · {quantity} {coin} (acquisition cost {cost} €)',
    cryptoRewardsTitle: 'Crypto rewards',
    cryptoRewardsLead: 'They enter at cost 0 and are taxed when sold, not when received.',
    cryptoRewardLine: '{date} · {quantity} {coin}',
    cryptoBusinessNote:
      'Very frequent crypto trading may be treated as business activity. The tool does not judge this.',
    changeCountries: 'Change',
    sectionsTitle: 'Fill in on the NAP portal',
    sections: {
      app3: 'Appendix 3 · Part I',
      app5: 'Appendix 5 · Table 2',
      app8p1: 'Appendix 8 · Part I',
      app6: 'Appendix 6 · Part I',
      app8p3: 'Appendix 8 · Part III',
      app9p2: 'Appendix 9 · Part II',
    },
    headings: {
      app3: 'APPENDIX No. 3 · PART I',
      app3Sub: 'Income from other economic activity · code {code}',
      app5: 'APPENDIX No. 5 · TABLE 2',
      app5Sub: 'Income from the sale of financial assets · code {code}',
      app8p1: 'APPENDIX No. 8 · PART I',
      app8p1Sub: 'Shares and equity interests abroad as of 31.12.{year}',
      app8p3: 'APPENDIX No. 8 · PART III',
      app8p3Sub: 'Income from foreign sources (dividends)',
      app6: 'APPENDIX No. 6 · PART I',
      app6Sub: 'Income from other sources · code {code}',
      app9p2: 'APPENDIX No. 9 · PART II',
      app9p2Sub: 'Tax credit for tax paid abroad (interest)',
    },
    blockTitle: {
      app5: 'Code {code}',
      row: 'Row {n} · {name}',
      expenseGroup: '{percent}% expenses',
      total: 'Total',
    },
    fields: {
      salePrice: 'Total sale prices on the sale or exchange of financial assets',
      acquisitionCost: 'Total acquisition cost of the financial assets in column 3',
      profit: 'Profits realised during the year',
      loss: 'Losses realised during the year',
      kind: 'Type',
      country: 'Country',
      quantity: 'Quantity',
      acquisitionDate: 'Date and year of acquisition',
      costOriginal: 'Total acquisition cost in the original currency',
      costEur: 'Total acquisition cost in euro',
      payer: 'Name of the person who paid the income',
      incomeCode: 'Income type code',
      methodCode: 'Code of the method for avoiding double taxation',
      gross: 'Gross income, including the tax paid',
      foreignTax: 'Tax paid abroad',
      bgTax: 'Permissible amount of the tax credit',
      allowedCredit: 'Amount of the tax credit recognised',
      taxDue: 'Tax due, payable under Art. 67(4) of the Personal Income Tax Act',
      interestGross: 'Interest, gross amount (no expenses)',
      otherGross: 'Other income, gross amount (no expenses)',
      app3Gross: 'Income received (row 1)',
      app3Base: 'Income before expenses (row 3)',
      app3Expenses: 'Expenses of the activity (row 4)',
      app3Taxable: 'Taxable income (row 5)',
      app3Total: 'Total taxable income (row 6)',
    },
    values: { shares: 'Shares' },
    copy: 'Copy',
    entered: '✓ Entered',
    copyFailed: 'Copying failed. Type the number in by hand.',
    showHow: 'Show the calculation',
    progress: '{done} of {total} entered',
    allEntered: '✓ All entered',
    explainTitle: 'Where it comes from',
    emptySection: 'Nothing to fill in in this section.',
    nothingToDeclare: 'There is nothing to declare for {year} from these files.',
    formNotice:
      'The field labels follow the 2025 form. We will check them against the {year} form when NAP publishes it.',
    openQuestionsTitle: 'Open questions that affect your numbers',
    choiceMade: 'Used: {choice}',
    impactLine: 'Another reading ({policy}) would change "{field}" by {amount} €',
    csvHeader: 'Section;Row;Field;Value',
    businessTitle: "Payouts marked as a trader's activity (Appendix 2)",
    businessLead:
      "The tool does not fill in Appendix 2: it needs accounting, so ask an accountant. A trader's income follows the accounting rules, not the day of payment, so this list is not an amount to type into the return.",
    businessLine: '{date} · {tool}: {amount} {currency} = {eur} € at the BNB rate of the day',
    disclaimer: 'This tool is not tax advice. You are responsible for the return you file.',
  },
  declaration: {
    viewLabel: 'View',
    viewForm: 'As in the return',
    viewFields: 'Field by field',
    portalComputes: 'The NAP portal works this row out by itself. We show it so that you can check it.',
    euroNote: '* In the 2025 form the column is "In leva". For {year} the amounts are in euro.',
    copyCell: 'Copy: {label}',
    closeExplain: 'Close',
    formNumber: 'Form {n}',
    attachedNote:
      '(The appendix is an integral part of the annual tax return under Art. 50 of the Personal Income Tax Act and is filed together with form 2001)',
    app5: {
      title: 'Appendix No. 5',
      subtitle: 'income from the transfer of rights or property',
      part1: 'Part I - Forming the taxable income',
      table2: 'Table 2',
      cols: {
        n: 'No.',
        code: 'Code',
        c3: 'Total sale prices on the sale or exchange of financial assets',
        c4: 'Total acquisition cost of the financial assets in column 3',
        c5: 'Profits realised during the year (the amount in this column is not the result of columns 3 and 4)',
        c6: 'Losses realised during the year (the amount in this column is not the result of columns 3 and 4)',
      },
      row4: 'Total for the year (sum of rows 1 to 3)',
      row5: 'Difference between row 4 in column 5 and column 6 (if negative, enter zero)',
      row6: 'Expenses for the activity (10 per cent of row 5)',
      row7: 'Taxable income from the property under Table 2 (row 5 – row 6)',
    },
    app3: {
      title: 'Appendix No. 3',
      subtitle: 'income from other economic activity',
      part1: 'Part I - Forming the taxable income',
      cols: {
        n: 'No.',
        row: 'Row',
        code60: '60% expenses: code',
        amount60: '60% expenses: amount',
        code40: '40% expenses: code',
        amount40: '40% expenses: amount',
        code25: '25% expenses: code',
        amount25: '25% expenses: amount',
      },
      row1: 'Income received',
      row2: 'The tool does not fill in this row; if it applies to you, rows 3–6 will differ',
      row3: 'Income before expenses (row 1 – row 2)',
      row4: 'Flat expenses of the activity',
      row5: 'Taxable income (row 3 – row 4)',
      row6: 'Total taxable income (sum of row 5)',
      rowNotCalculated: 'Not calculated here: it depends on the social security contributions you paid',
      note: 'Amounts are in euro. The row descriptions are short and in our own words, and the layout follows an older form: check it against the NAP portal.',
      partIII:
        'For codes 304 and 307, Part III of the appendix also asks who paid the income. The tool does not fill it in.',
    },
    app6: {
      title: 'Appendix No. 6',
      subtitle: 'income from other sources under Art. 35 of the Personal Income Tax Act',
      part1: 'Part I - Forming the taxable income (interest, code 603)',
      part1Other: 'Part I - Forming the taxable income',
      cols: {
        n: 'No.',
        c1: 'Code',
        c2: 'Gross amount of the income (no expenses)',
      },
      note: 'Interest from abroad is declared at its gross amount, with no expenses. If tax was withheld abroad, see Appendix No. 9.',
      noteOther: 'Income with code 606 is entered at its gross amount, with no expenses.',
    },
    app9: {
      title: 'Appendix No. 9',
      subtitle: 'applying methods for avoiding double taxation',
      part2: 'Part II - Tax credit for tax paid abroad (Art. 76 of the Personal Income Tax Act)',
      part2Cols: {
        c1: 'No.',
        c2: 'Country',
        c3: 'Income type code',
        c4: 'Code of the method for avoiding double taxation',
        c5: 'Gross income, including the tax paid',
        c6: 'Expenses',
        c7: 'Taxable income (column 5 – column 6)',
        c8: 'Tax paid abroad',
        c9: 'Tax on the income under Bulgarian law',
        c10: 'Amount of the tax credit recognised',
      },
      part2Total: 'Total tax credit recognised:',
      proofNote:
        'Evidence of the amount of tax paid abroad, stated in column 8 of Part II, must be attached to the annual tax return.',
    },
    app8: {
      title: 'Appendix No. 8',
      subtitle:
        'shares, equity interests in companies, places of business, fixed bases and real estate held abroad; tax due under Art. 67(4) of the Personal Income Tax Act on dividends, liquidation shares and income under Art. 38(5) item 2, (8) and (14) of the Act from foreign sources',
      notInBase:
        'The data in this appendix does not take part in forming the total annual tax base and the annual tax base under Art. 28 of the Personal Income Tax Act',
      part1:
        'Part I - Information on shares and equity interests in companies abroad held on 31 December of the tax year',
      part1Cols: {
        n: 'No.',
        c1: 'Type',
        c2: 'Country',
        c3: 'Quantity',
        c4: 'Date and year of acquisition (ddmmyyyy)',
        cost: 'Total acquisition cost',
        c5: 'In the relevant currency',
        c6: 'In euro *',
      },
      part3:
        'Part III - Determining the final tax due under Art. 38 of the Personal Income Tax Act on income from foreign sources of resident individuals',
      part3Cols: {
        c1: 'No.',
        c2: 'Name of the person who paid the income',
        c3: 'Country',
        c4: 'Income type code',
        c5: 'Code of the method for avoiding double taxation',
        c6: 'Gross income, including the tax paid (for income with code 8141; 816; 817, 8171 and 822)',
        c7: 'Documented acquisition cost (for income with code 8142) / Acquisition cost of the shares or equity interests (for income with code 815)',
        c8: 'Positive difference between column 6 and column 7 (only for income with code 8142 or 815)',
        c9: 'Tax paid abroad',
        c10: 'Permissible amount of the tax credit',
        c11: 'Amount of the tax credit recognised',
        c12: 'Tax due, payable under Art. 67(4) of the Personal Income Tax Act',
      },
      part3Total:
        'Total final tax under Art. 38(1) of the Personal Income Tax Act on dividends and liquidation shares from foreign sources:',
      proofNote:
        'Evidence of the amount of tax paid abroad, stated in column 9 of Part III, must be attached to the annual tax return.',
    },
  },
  beforeStart: {
    title: 'Before you start',
    lead: 'Check these things when you open the annual tax return on the NAP portal.',
    listJoin: ' and ',
    appendixNo: 'No. {n}',
    rowNo: 'row {n}',
    items: {
      period: 'The return for {year} is filed from 10 January to 30 April {next}.',
      periodBusiness:
        "The return for {year} is filed from 10 January {next}. Appendices No. 3 and No. 6 are due by 30 April, and Appendix No. 2 (a trader's activity) by 30 June {next}. If you have both, ask an accountant which deadline applies to you.",
      app3Other:
        'If you have other income for Appendix No. 3 (for example from a civil contract), add it to these amounts: only the payouts you entered are here.',
      socialSecurity:
        'Social security contributions: the tool does NOT calculate them. According to NAP, a self-employed professional or a trader insures themselves: registration within 7 days of starting, monthly contributions by the 25th and a yearly settlement, also when they have an employment contract. Check what applies to you.',
      vat: 'VAT: the tool does NOT check this. See which Meta company issued your invoice. If it is Meta Platforms Ireland, registration under Art. 97a(2) of the VAT Act is normally required before the first service, whatever the amount. If it is another company (for example in the USA), ask an accountant what applies.',
      advanceTax:
        'Advance tax: the tool does NOT calculate it. For income in Appendix No. 3 it is normally due quarterly for the first three quarters and declared under Art. 55 of the Personal Income Tax Act. Check what applies to you.',
      markAppendices: 'You will fill in Appendix {list}.',
      rowsPart3: 'In the main return (form 2001), Part III "Appendices to the return", put an "X" on {rows}.',
      otherIncome:
        'If you have other income (salary, rent, fees), tick their appendices too. This tool fills in only Appendix No. 3 (Part I, up to row 6) and No. 6 (code 606) for Facebook/Instagram payouts, No. 5 (Table 2), No. 6 (interest, code 603), No. 8 and No. 9 (Part II) for your securities and broker interest.',
      app6Other:
        'Enter the payouts marked as income from ads in Appendix No. 6, Part I, code 606: {amount} €. It is a gross amount, with no expenses.',
      app6Interest:
        'Enter the interest in Appendix No. 6, Part I, code 603: {amount} €. It is a gross amount, with no expenses. The NAP portal works out the tax on it.',
      app9Credit:
        'Enter the tax withheld abroad on the interest in Appendix No. 9, Part II. The credit recognised is {amount} € (at most 10% of the interest).',
      proofInterest:
        'Attach evidence of the tax withheld abroad on the interest as well (column 8 of Part II of Appendix No. 9). Include the number of documents on row 18 in Part III of form 2001.',
      app5Part2:
        'In Appendix No. 5 fill in Part II as well: row 1 takes the sum of row 7 of Table 1 (if you have other sales) and row 7 of Table 2. Rows 2 and 3 are filled in only if you pay health contributions under Art. 40(5) of the Health Insurance Act.',
      noApp9:
        'Appendix No. 9 is not needed for dividends: the tax credit is worked out in Appendix No. 8, Part III.',
      proof:
        'Attach evidence of the tax withheld abroad (column 9 of Part III), for example the broker annual statement. State the number of attached documents on row 18 in Part III of form 2001.',
      app8Tax: 'The tax payable under Appendix No. 8, Part III is {amount} €. Pay it by 30 April {next}.',
      app8NoTax: 'There is no tax payable under Appendix No. 8, Part III: the tax withheld abroad covers it.',
      euro: 'All amounts for {year} are in euro.',
    },
  },
  illustrations: {
    show: 'Show in the form',
    hide: 'Hide',
    caption: 'This is how it looks in the paper form for 2025.',
    mainTitle: 'Form 2001 · Part III - Appendices to the return',
    mainNote: 'Put an "X" next to the name of the form if it is attached to the return',
    mainRows: {
      r1: 'Form 2011: Appendix No. 1 income from employment relationships',
      r2: 'Form 2021: Appendix No. 2 income from business activity as a sole trader and income from other business activity under Art. 29a of the Personal Income Tax Act',
      r3: 'Form 2031: Appendix No. 3 income from other business activity',
      r4: 'Form 2041: Appendix No. 4 income from rent or other paid provision of rights or property for use',
      r5: 'Form 2051: Appendix No. 5 income from the transfer of rights or property',
      r6: 'Form 2061: Appendix No. 6 income from other sources under Art. 35 of the Personal Income Tax Act',
      r7: 'Form 2071: Appendix No. 7 income from activities subject to patent tax …',
      r8: 'Form 2081: Appendix No. 8 shares, equity interests in companies … abroad; tax due under Art. 67(4) of the Personal Income Tax Act …',
      r9: 'Form 2091: Appendix No. 9 applying methods for avoiding double taxation …',
      r10: 'Form 2010: Appendix No. 10 use of tax reliefs',
      r11: 'Form 2020: Appendix No. 11 cash loans granted/received',
      r12: 'Form 2030: Appendix No. 12 recalculation of the final tax …',
      r13: 'Form 2013: Appendix No. 13 non-taxable income …',
    },
    row18:
      'Other documents or copies of them that are attached to the return under the Personal Income Tax Act (enter the total number of documents attached to the return)',
    row18Box: 'Number',
    app5Title: 'Appendix No. 5 · Part II – Forming the annual tax base',
    app5Rows: {
      r1: 'Taxable income (row 7 in column 9 of Table 1 + row 7 of Table 2)',
      r2: 'Mandatory contributions under Art. 40(5) of the Health Insurance Act, paid in advance during the year',
      r3: 'Final contributions under Art. 40(5) of the Health Insurance Act, including for past years',
      r4: 'Annual tax base for income from the transfer of rights or property (row 1 – row 2 – row 3)',
    },
    app5Row1Note:
      'Row 7 of Table 2 from your files: {amount} €. Add row 7 of Table 1 if you have other sales too.',
  },
  example: {
    start: 'Try an example',
    startHint: 'With made-up data, without uploading files',
    banner: 'This is an example with made-up data. None of it is yours.',
    leave: 'Start with your own files',
  },
  explain: {
    salesCount: 'Number of sales during the year: {count}',
    saleProceeds: '{date} · {symbol} · {quantity} sold',
    saleCost: '{symbol}: average price {average} € × {quantity} = {cost} €',
    gainsCount: 'Sum of the gains (number of sales: {count})',
    lossesCount: 'Sum of the losses (number of sales: {count})',
    saleGain: '{date} · {symbol}: {gain} €',
    lot: 'Purchase {date}: {quantity} for {amount} {currency}',
    averageNote: 'The cost is the weighted average of all purchases left after the sales.',
    countrySource: 'Country: {source}',
    countryFromFile: 'from the broker file',
    countryFromUser: 'entered by you',
    dividend: 'Dividend {date}: gross {gross} {currency}, tax withheld {tax} {currency}',
    interest: '{payer}, interest of {date} ({kind}): {gross} {currency}',
    interestWithTax:
      '{payer}, interest of {date} ({kind}): gross {gross} {currency}, tax withheld {tax} {currency}',
    interestKindBrokerCash: 'cash in the account',
    interestKindLending: 'shares lent out',
    interestSum: 'Sum of the interest in euro (payments: {count}) = {total} €',
    payout: '{payer} · {tool}, payout of {date}: {gross} {currency}',
    payoutSum: 'Sum of the payouts in euro (count: {count}) = {total} €',
    flatExpenses: '{percent}% of {gross} € = {expenses} €',
    payoutTaxable: '{gross} € − {expenses} € = {taxable} €',
    payoutCodeGross: 'Code {code}: {gross} €',
    payoutGroupGross: 'Sum of the codes with the same expenses = {total} €',
    payoutGroupTaxable: 'Taxable income with {percent}% expenses: {taxable} €',
    payoutTotal: 'Total = {total} €',
    interestBgTax: '10% of {gross} € = {bgTax} €',
    bgTax: '5% of {gross} € = {bgTax} €',
    credit: 'Credit = the smaller of {foreignTax} € and {bgTax} € = {credit} €',
    due: '{bgTax} € − {credit} € = {due} €',
    convertEur: '{amount} {currency} ÷ {rate} (BNB rate of {rateDate}) = {eur} €',
    convertBgn:
      '{amount} {currency} × {rate} leva per {unit} (BNB rate of {rateDate}) = {bgn} leva ÷ 1.95583 = {eur} €',
    noRateDay: 'There is no rate for {date}; the last one before it was used ({rateDate}).',
    source: 'File {file}, row {row}',
    manualSource: 'Entered by hand, entry {row}',
    convertedCost:
      '{amount} {currency} = {converted} {holdingCurrency} at the BNB rates of {date}; this is how the purchase enters the cost in {holdingCurrency}',
    convertedFee:
      'Fee {fee} {feeCurrency} = {converted} {currency} at the BNB rates for {date}; included in the cost in {currency}',
    feeCoin: 'Fee in {coin}: {quantity} at average acquisition cost = {cost} € (reduces the sale price)',
  },
  manualEntry: {
    open: '+ Enter an asset without a file by hand',
    title: 'Manual entry',
    lead: 'For assets you have no broker file for: for example funds held through DSK, or shares whose acquisition cost you worked out with a tax adviser. Facebook/Instagram payouts are entered here too.',
    kinds: {
      lot: 'Purchase',
      sale: 'Sale',
      dividend: 'Dividend',
      split: 'Split',
      payout: 'Facebook/Instagram payout',
    },
    kindSwitchLabel: 'Type of entry',
    fields: {
      label: 'Ticker or short name',
      name: 'Full name (optional)',
      isin: 'ISIN (optional)',
      country: 'Issuer country',
      instrumentKind: 'Type',
      date: 'Date',
      currency: 'Currency',
      quantity: 'Quantity',
      totalCost: 'Total acquisition cost, including fees',
      proceeds: 'Sale proceeds, after fees',
      gross: 'Gross dividend',
      taxWithheld: 'Foreign tax withheld',
      splitFrom: 'Old shares',
      splitTo: 'New shares',
      tool: 'Monetization tool',
      amount: 'Amount',
      payoutDate: 'Date the money arrived',
      payoutAmount: 'Amount paid by Meta',
      payoutTax: 'Tax withheld (0 if none)',
    },
    chooseTool: 'Choose a tool',
    payoutHint:
      'The date is the day the money reached your bank or PayPal account, not the invoice date. The amount is what Meta paid, in its currency, before the fee of the bank or PayPal and before any exchange.',
    chooseCurrency: 'Choose a currency',
    instrumentKinds: {
      share: 'Shares (including SICAV funds)',
      etf: 'Exchange-traded fund (ETF)',
      fund: 'Contractual fund (not declared in Appendix 8, Part I)',
      crypto: 'Crypto (a coin; no country or ISIN)',
    },
    add: 'Add',
    save: 'Save changes',
    cancel: 'Cancel',
    edit: 'Edit',
    remove: 'Remove',
    empty: 'No entries yet.',
    saveFile: 'Save the entered data to a file',
    loadFile: 'Load from a file',
    loadErrors: {
      invalidFile: 'The file is not a StatementToTax save file.',
      unsupportedVersion: 'The file is from a newer version of the tool.',
      invalidEntry: 'Entry {index} in the file is invalid.',
    },
    errors: {
      required: 'Required field.',
      invalidNumber: 'Enter a number, for example 123.45.',
      mustBePositive: 'Must be greater than zero.',
      taxAboveGross: 'The tax cannot be higher than the gross dividend.',
      invalidIsin: 'Invalid ISIN (12 characters, for example US0378331005).',
      invalidDate: 'Invalid date.',
      afterTaxYear: 'The date is after the end of the tax year.',
      beforeTaxYear: 'The date is before the start of the tax year.',
      payoutTaxNotSupported:
        'The tool cannot yet credit tax withheld on this kind of income. Declare this payout with the help of an accountant.',
      unknownCurrency: 'Choose a currency from the list.',
      unknownCountry: 'Choose a country from the list.',
      splitSame: 'The number of old and new shares cannot be the same.',
      cryptoNoDividend: 'Crypto has no dividend. Choose another kind.',
    },
    table: {
      caption: 'Entries',
      number: 'No.',
      type: 'Type',
      amount: 'Amount',
      actions: 'Actions',
    },
    splitHint:
      'Example: for a 1-for-10 split enter 1 and 10. The ticker must be the same as in the broker file, and purchases of these shares entered by hand must have no ISIN.',
    cryptoHint:
      'Crypto bought before your files start or outside them: enter the coin (e.g. BTC), the quantity, the date and the total price you paid. The ticker is the coin symbol, as on the exchange.',
    vmwareHint:
      'Broadcom shares from the VMware exchange: enter them as a purchase with the date and cost you settled with a tax adviser.',
  },
  openQuestionOptions: {
    'chosen-by-user': 'you choose the kind of income',
    'payer-amount': 'the amount paid by Meta',
    'amount-received': 'the amount received',
    'value-given-by-user': 'the value is entered by you',
    'par-value': '1 stablecoin = 1 dollar or 1 euro',
    'average-cost-added-to-fee': 'at average cost, added to the fee',
    'sold-at-market-value': 'sold at market value',
    'cost-stays-with-holding': 'the cost stays with the remaining coins',
    'cost-lost': 'the cost of the fee is lost',
    'same-coins': 'same coins, not a sale',
    separate: 'separate operations',
    'bgn-per-lot': 'rounding in leva for each purchase',
    'eur-per-lot': 'rounding in euro for each purchase',
    none: 'no intermediate rounding',
    'previous-published': 'the last rate published before that day',
    'manual-cost': 'the cost is entered by hand',
    'one-row-per-instrument': 'one row for each security',
    'first-purchase-currency': 'one row in the currency of the first purchase',
    'one-row-per-currency': 'a separate row for each currency',
    include: 'included in the list',
    'reduce-sale-price': 'fees reduce the sale price',
    'converted-at-bnb-rate': 'converted at the BNB rate',
    'left-out-of-original': 'left out of the cost in the original currency',
    'fmv-on-acquisition': 'market value on the day of acquisition',
    'derive-from-withholding-ratio': 'the gross is derived from the withholding ratio',
    'taxable-603': 'taxable, code 603',
    'exempt-eu-bank-deposit': 'exempt (deposit in an EU or EEA bank)',
    'code-603': 'interest, code 603',
    'code-606': 'other income, code 606',
    'bulgarian-tax': 'at most 10% (the Bulgarian tax)',
    'treaty-rate': 'at most the treaty rate',
    'zero-cost-taxed-on-sale': 'cost 0, taxed on sale',
    'income-on-receipt': 'income on receipt',
    'not-declared': 'not declared',
    'weighted-average-by-analogy': 'weighted average, by analogy',
    'own-wallet-no-sale': 'own wallet, not a sale',
    rename: 'rename, no sale',
    swap: 'swap, taxable sale',
  },
  contact: {
    pageTitle: 'Contact us',
    lead: 'A question, a wrong number or an idea for something new? Write to us here. We reply to the email address you give.',
    backToTool: '← Back to the tool',
    privacyTitle: 'What happens to your message',
    privacy: [
      'Only the text you type in the fields below is sent. The form has no file field and cannot see the files you loaded into the tool.',
      "It goes through our small server at Cloudflare (the same service that runs the site's domain and email) straight to the maintainer's inbox. The server keeps no copy and does not log the text.",
      'Only this page can send anything. The tool page still cannot make requests outside the site.',
    ],
    noFilesWarning:
      'Do not paste rows from statements, account numbers or amounts. We do not need them: describe in words what you see and what you expected (broker, file type, the text of the error message). If needed, we will ask for a made-up example.',
    nameLabel: 'Name',
    emailLabel: 'Email for our reply',
    optional: '(optional)',
    emailHint: 'Without an email we cannot reply.',
    messageLabel: 'Message',
    counter: '{count} of {max} characters',
    honeypotLabel: 'Do not fill in this field',
    submit: 'Send',
    sending: 'Sending…',
    sentTitle: 'Your message was sent',
    sentText: 'Thank you! If you left an email address, we will reply there.',
    sendAnother: 'New message',
    fieldProblems: {
      required: 'Write a message.',
      'too-short': 'The message is too short (at least {min} characters).',
      'too-long': 'The text is too long (at most {max} characters).',
      'not-an-email': 'This does not look like an email address. Check it or leave the field empty.',
      'line-break': 'The name must be on one line.',
    },
    sendErrors: {
      offline:
        'There is no internet connection. The message was not sent; your text is still in the field, try again when you are online.',
      unreachable:
        'The message server is not answering. The message was not sent; your text is still in the field. Try again shortly or email us at the address below.',
      invalid: 'The message was not accepted. Check the fields and try again.',
      'too-large': 'The message is too long. Shorten it and try again.',
      forbidden: 'The server did not accept the message. Please email us at the address below.',
      'rate-limited': 'You sent several messages in a short time. Wait a minute and try again.',
      server: 'The message could not be sent. Try again shortly or email us.',
    },
    emailAlternative: 'Prefer email? Write to',
    mailtoSubject: 'StatementToTax',
    mailtoBody:
      'Please do not attach broker statements or any other file with your data. Describe the problem in words; if needed, we will ask for a made-up example.\n\n',
  },
  footer: {
    safety: 'Safety and privacy (in Bulgarian)',
    guides: 'Tax return guides (in Bulgarian)',
    contact: 'Contact us',
    source: 'Open source on GitHub',
    license: 'AGPL-3.0 licence',
  },
  fileKinds: {
    'transaction-history': 'Transaction History (Binance)',
    'spot-orders': 'Spot orders (KuCoin)',
    'convert-orders': 'Convert orders (KuCoin)',
    deposits: 'Deposits (KuCoin)',
    withdrawals: 'Withdrawals (KuCoin)',
    'earn-profit': 'Earn profit (KuCoin)',
    unsupported: 'Unsupported file',
    'account-statement': 'Account statement',
    'pnl-statement': 'Profit and loss',
    'benefit-history': 'Benefit History',
    'gains-losses': 'Gains & Losses (expanded)',
    'gains-losses-collapsed': 'Gains & Losses (collapsed)',
  },
};
