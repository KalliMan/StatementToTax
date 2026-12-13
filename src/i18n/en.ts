import type { Messages } from './bg';

export const en: Messages = {
  app: {
    name: 'StatementToTax',
    taxYearLabel: 'Tax year {year} · Bulgaria',
    privacyBadge: 'Your files never leave your device',
    languageSwitchLabel: 'Language',
  },
  home: {
    title: 'From broker statement to the annual tax return',
    lead: 'Upload your broker files and see exactly what to fill in Appendix 5 and Appendix 8 on the NAP portal, field by field.',
    comingSoon: 'Work in progress. The first version will support Revolut and E*Trade.',
    disclaimer: 'This tool is not tax advice. You are responsible for the return you file.',
  },
  issues: {
    'unsupported-tax-year': 'Tax year {year} is not supported. This version supports tax year 2026 only.',
    'unsupported-event-type':
      'An event of type {type} is not calculated yet. The calculation was stopped so that you do not get a wrong amount. Check the row in the file and handle this case by hand, ideally with an accountant.',
    'event-needs-review':
      'This row needs a review (reason: {reason}). The calculation was stopped until the reason is resolved.',
    'interest-not-supported':
      'The files contain interest in the tax year. Interest is taxable, but this version cannot calculate it. The calculation was stopped so that you do not miss income; declare the interest separately.',
    'holding-negative':
      'On {date} you sell {instrument}, but according to the files you hold only {quantity} before the sale. The files probably do not cover the whole history since the first purchase. Upload the full "All time" statement from every broker where you bought this security.',
    'split-mismatch':
      'Split of {instrument}: the event expects {expected} shares before the split, but the files give {actual}. Part of the history is probably missing; upload the full statement for the whole period.',
    'missing-rate':
      'There is no BNB rate for {currency} on {date} (nor in the 10 days before). Update the rate data or check the date and currency of the row.',
    'missing-field':
      'The field "{field}" is missing or invalid in the row. Check the file and upload it again.',
    'missing-country':
      'The issuer country is missing for {instrument}. It is required for Appendix 8. Add the country to continue.',
    'mixed-currency-holding':
      'Purchases of {instrument} are in different currencies ({currencies}). This version does not mix currencies in one holding. Check the files.',
    'event-after-tax-year': 'An event dated {date} is after the end of the tax year and was skipped.',
    'file-is-pdf':
      'The file {file} is a PDF. Download the statement as CSV (Revolut: Invest → More → Documents → Stocks → Account statement → CSV, period "All time").',
    'file-not-recognized':
      "The file {file} was not recognised. Only CSV files in the format of the supported brokers' statements, as UTF-8 text, are supported. Download the statement again and do not edit it.",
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
    'instrument-conflict':
      'The symbol {symbol} has different ISINs in the files ({isins}). Check the files: one symbol must be one security.',
    'broker-limit':
      'The free version supports at most {limit} brokers at a time. Remove the files of one of the brokers.',
  },
  openQuestions: {
    'leva-cost-rounding': {
      title: 'Rounding of costs paid before 2026',
      explanation:
        'Purchases before 2026 are converted to leva at the BNB rate of the purchase day and then to euro at 1.95583. No source settles whether rounding to stotinki is done for each purchase separately or only on the total.',
      defaultChoice:
        "Each purchase's leva amount is rounded to stotinki; the euro amount is kept exact until the final figure.",
    },
    'no-rate-day': {
      title: 'Days without a BNB rate',
      explanation: 'There is no rule for weekends and holidays, when BNB publishes no rate.',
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
  },
  brokers: {
    revolut: { name: 'Revolut', files: 'Account statement (CSV) and Profit and loss (CSV)' },
  },
  fileKinds: {
    'account-statement': 'Account statement',
    'pnl-statement': 'Profit and loss',
  },
};
