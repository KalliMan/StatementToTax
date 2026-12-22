// The full flow in a real browser, one test per broker: choose it, add made-up files, check, read the results.
// The expected numbers are those of the engine's own tests for the same files.
import { buildXlsx } from '../src/brokers/shared/xlsxBuilder';
import { gl2025Sheet, gl2026Sheet, benefitHistorySheets } from '../src/brokers/etrade/fixtures';
import { ibkrCsv, t212Csv } from '../src/test/multiBrokerFiles';
import {
  bg,
  chooseBrokers,
  chooseCountry,
  csvFile,
  downloadCsv,
  expect,
  fixture,
  goToResults,
  nextButton,
  test,
  upload,
  values,
} from './helpers';
import type { Upload } from './helpers';

const xlsx = (name: string, bytes: Uint8Array): Upload => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer: Buffer.from(bytes),
});

const revolut = [
  fixture('src/brokers/revolut/fixtures/account-statement.csv'),
  fixture('src/brokers/revolut/fixtures/pnl-usd.csv'),
];

test('Revolut: from the first page to the numbers, the explanation and the CSV file', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await chooseBrokers(page, /Revolut/);
  await expect(nextButton(page)).toBeDisabled();
  await upload(page, ...revolut);
  await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(2);
  await nextButton(page).click();
  await goToResults(page);

  // Copy puts the value on the real clipboard and ticks the cell.
  const copy = page.getByRole('button', {
    name: bg.declaration.copyCell.replace('{label}', bg.results.fields.salePrice),
  });
  await copy.click();
  await expect(copy).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('213.91');

  // Clicking a number explains it, down to the file and row.
  await page.getByRole('button', { name: '213,91', exact: true }).click();
  await expect(page.getByRole('complementary')).toContainText('account-statement.csv');

  const { download, lines } = await downloadCsv(page);
  expect(download.suggestedFilename()).toBe('statementtotax-2026.csv');
  expect(values(lines, 'app5', 'salePrice')).toEqual(['213.91']);
  expect(values(lines, 'app5', 'acquisitionCost')).toEqual(['171.73']);
  expect(values(lines, 'app5', 'profit')).toEqual(['42.18']);
  expect(values(lines, 'app5', 'loss')).toEqual(['0.00']);
  expect(values(lines, 'app8p1', 'quantity')).toEqual(['2', '0.5']);
  expect(values(lines, 'app8p3', 'gross')).toEqual(['0.38']);

  await page.getByRole('button', { name: bg.nav.startOver }).click();
  await expect(page.getByRole('heading', { level: 2, name: bg.brokerPick.title })).toBeVisible();
});

test('E*Trade: three Excel files, a country to choose, then the results', async ({ page }) => {
  await chooseBrokers(page, /E\*Trade/);
  await upload(
    page,
    xlsx('BenefitHistory.xlsx', buildXlsx(benefitHistorySheets)),
    xlsx('G&L_Expanded_2026.xlsx', buildXlsx([gl2026Sheet])),
    xlsx('G&L_Expanded_2025.xlsx', buildXlsx([gl2025Sheet])),
  );
  await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(3);
  await nextButton(page).click();

  await expect(page.getByText(bg.check.countriesTitle)).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();
  await chooseCountry(page, /ACME/, 'US');
  await goToResults(page);

  const { lines } = await downloadCsv(page);
  expect(values(lines, 'app8p1', 'quantity')).toEqual(['35']);
  expect(values(lines, 'app8p1', 'country')).toEqual(['US']);
  expect(values(lines, 'app5', 'salePrice')[0]).toMatch(/^[1-9]\d*\.\d\d$/);
});

test('Trading 212, Interactive Brokers and a purchase typed in: one average cost', async ({ page }) => {
  await chooseBrokers(page, /Trading 212/, /Interactive Brokers/);
  await upload(page, csvFile('t212.csv', t212Csv), csvFile('ibkr.csv', ibkrCsv));
  await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(2);

  // The sale of May needs the shares bought before the files start.
  const t = bg.manualEntry;
  await page.getByRole('button', { name: t.open }).click();
  await page.getByLabel(t.fields.label, { exact: true }).fill('ACME');
  await page.getByLabel(t.fields.isin, { exact: true }).fill('US0000000001');
  await chooseCountry(page, t.fields.country, 'US');
  await page.getByLabel(t.fields.date, { exact: true }).fill('2025-01-15');
  await page.getByLabel(t.fields.currency, { exact: true }).selectOption('EUR');
  await page.getByLabel(t.fields.quantity, { exact: true }).fill('20');
  await page.getByLabel(t.fields.totalCost, { exact: true }).fill('5000');
  await page.getByRole('button', { name: t.add, exact: true }).click();

  await nextButton(page).click();
  await goToResults(page);

  // 40 shares for €8000 (€200 each): 15 sold for €4500, then 5 for €750; 20 are left.
  const { lines } = await downloadCsv(page);
  expect(values(lines, 'app5', 'salePrice')).toEqual(['5250.00']);
  expect(values(lines, 'app5', 'acquisitionCost')).toEqual(['4000.00']);
  expect(values(lines, 'app5', 'profit')).toEqual(['1500.00']);
  expect(values(lines, 'app5', 'loss')).toEqual(['250.00']);
  expect(values(lines, 'app8p1', 'quantity')).toEqual(['20']);
  expect(values(lines, 'app8p1', 'costEur')).toEqual(['4000.00']);
});

test('Binance and KuCoin: coins moved between them are not a sale', async ({ page }) => {
  // Euro pairs only, so no exchange rate is involved.
  const binance = [
    'User_ID,UTC_Time,Account,Operation,Coin,Change,Remark',
    '1,2026-02-01 10:00:00,Spot,Transaction Spend,EUR,-1000,',
    '1,2026-02-01 10:00:00,Spot,Transaction Buy,BTC,0.05,',
    '1,2026-02-01 10:00:00,Spot,Transaction Fee,BTC,-0.0001,',
    '1,2026-06-20 08:00:00,Spot,Withdraw,BTC,-0.0499,',
  ].join('\n');
  const deposits = [
    'UID,Account Type,Time(UTC+02:00),Coin,Amount,Fee,Hash,Deposit Address,Transfer Network,Status,Remarks',
    '7,Funding,2026-06-20 12:00:00,BTC,0.0498,0,h1,addr,BTC,SUCCESS,',
  ].join('\n');
  const spot = [
    'UID,Account Type,Order ID,Order Time(UTC+02:00),Symbol,Side,Order Type,Order Price,Order Amount,Avg. Filled Price,Filled Amount,Filled Volume,Filled Volume (USDT),Filled Time(UTC+02:00),Fee,Fee Currency,Tax,Status',
    '7,Trade,K1,2026-07-01 10:00:00,BTC-EUR,sell,limit,1,0.0498,1,0.0498,1500,1,2026-07-01 10:00:00,1.5,EUR,0,DONE',
  ].join('\n');

  await chooseBrokers(page, /Binance/, /KuCoin/);
  await upload(
    page,
    csvFile('binance.csv', binance),
    csvFile('kucoin-deposits.csv', deposits),
    csvFile('kucoin-spot.csv', spot),
  );
  await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(3);
  await nextButton(page).click();

  await expect(page.getByText(bg.check.transfersTitle)).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();
  await page.getByLabel(bg.check.transferSame).check();
  await page.getByRole('button', { name: bg.check.migrationConfirm }).click();
  await goToResults(page);

  const { lines } = await downloadCsv(page);
  expect(values(lines, 'app5', 'salePrice')).toEqual(['1498.50']);
  expect(values(lines, 'app5', 'acquisitionCost')).toEqual(['1000.00']);
  expect(values(lines, 'app5', 'profit')).toEqual(['498.50']);
});

test('Revolut and Trading 212 with the same ticker: asked whether it is one share', async ({ page }) => {
  // Revolut's statement gives no ISIN. Euro only, so no exchange rate is involved.
  const statement = [
    'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
    '2026-01-02T09:00:00.000Z,,CASH TOP-UP,,,EUR 900,EUR,1.00',
    '2026-01-05T15:00:00.000Z,ACME,BUY - MARKET,2,EUR 100.00,EUR 200.00,EUR,1.00',
    '2026-04-01T15:00:00.000Z,ACME,SELL - MARKET,1,EUR 150.00,EUR 150.00,EUR,1.00',
  ].join('\n');
  const t212 = [
    'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
    'Market buy,2026-02-02 10:00:00,US0000000001,ACME,Acme Corp,3,200.00,EUR,600.00,EUR,T1',
    'Market sell,2026-03-02 10:00:00,US0000000001,ACME,Acme Corp,1,300.00,EUR,300.00,EUR,T2',
  ].join('\n');

  await chooseBrokers(page, /Revolut/, /Trading 212/);
  await upload(page, csvFile('account-statement.csv', statement), csvFile('t212.csv', t212));
  await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(2);
  await nextButton(page).click();

  await expect(page.getByRole('heading', { name: bg.check.securitiesTitle })).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();
  await page.getByRole('button', { name: bg.check.migrationConfirm }).click();
  await chooseCountry(page, /ACME/, 'US');
  await goToResults(page);

  // 5 shares for €800 = €160 each: 1 sold for €300, then 1 for €150; 3 are left.
  const { lines } = await downloadCsv(page);
  expect(values(lines, 'app5', 'salePrice')).toEqual(['450.00']);
  expect(values(lines, 'app5', 'acquisitionCost')).toEqual(['320.00']);
  expect(values(lines, 'app5', 'profit')).toEqual(['140.00']);
  expect(values(lines, 'app5', 'loss')).toEqual(['10.00']);
  expect(values(lines, 'app8p1', 'quantity')).toEqual(['3']);
  expect(values(lines, 'app8p1', 'costEur')).toEqual(['480.00']);
});
