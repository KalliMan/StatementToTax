// What only a real browser shows: refused and incomplete files, the example, the language switch, the phone width
// and working without internet.
import {
  bg,
  chooseBrokers,
  chooseCountry,
  csvFile,
  expect,
  fixture,
  goToResults,
  nextButton,
  test,
  upload,
} from './helpers';
import { en } from '../src/i18n/en';
import { t212Csv } from '../src/test/multiBrokerFiles';

test('refuses a PDF and an unknown file, and goes on once they are removed', async ({ page }) => {
  await chooseBrokers(page, /Revolut/);
  await upload(
    page,
    { name: 'statement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nbinary') },
    csvFile('notes.csv', 'just some words\nnothing here'),
  );
  await expect(page.getByText(bg.upload.status.pdf)).toBeVisible();
  await expect(page.getByText(bg.upload.status.unrecognized)).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();

  const remove = page.getByRole('button', { name: new RegExp(bg.upload.remove) });
  await remove.first().click();
  await remove.first().click();
  await expect(page.getByRole('listitem').filter({ hasText: 'statement.pdf' })).toHaveCount(0);
});

test('says on the Files page which file is missing, and does not go on', async ({ page }) => {
  await chooseBrokers(page, /Revolut/);
  await upload(page, fixture('src/brokers/revolut/fixtures/account-statement.csv'));
  await expect(page.getByText(bg.upload.status.recognized)).toBeVisible();
  await expect(page.getByText(bg.issues['revolut-pnl-missing'])).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();
});

test('stops the calculation on a sale of shares no file bought, naming the file and row', async ({
  page,
}) => {
  // Trading 212 sells 15 but bought only 10; the file that bought the rest is not loaded.
  await chooseBrokers(page, /Trading 212/);
  await upload(page, csvFile('t212.csv', t212Csv));
  await nextButton(page).click();
  await chooseCountry(page, /ACME/, 'US');

  await expect(page.getByRole('heading', { name: /Изчислението е спряно/ })).toBeVisible();
  await expect(
    page.getByText(bg.check.where.replace('{file}', 't212.csv').replace('{row}', '3')),
  ).toBeVisible();
  await expect(nextButton(page)).toBeDisabled();
});

test('runs the example, switches to English and leaves it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: bg.example.start }).click();
  await goToResults(page);
  await expect(page.getByText(bg.example.banner)).toBeVisible();

  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('button', { name: en.nav.downloadCsv })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('button', { name: en.example.leave }).click();
  await expect(page.getByRole('heading', { level: 2, name: en.brokerPick.title })).toBeVisible();
});

test('opens in English at /en/, and still switches to Bulgarian', async ({ page }) => {
  await page.goto('/en/');
  await expect(page.getByRole('heading', { level: 1, name: en.home.title })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('button', { name: 'БГ', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: bg.home.title })).toBeVisible();
});

test.describe('on a 375px phone', () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test('no step scrolls sideways', async ({ page }) => {
    const noSideScroll = async (step: string) => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, step).toBeLessThanOrEqual(0);
    };
    await page.goto('/');
    await noSideScroll('brokers');
    await page.getByRole('button', { name: bg.example.start }).click();
    await expect(page.getByText(bg.check.allGood)).toBeVisible();
    await noSideScroll('check');
    await page.getByRole('button', { name: bg.nav.back }).click();
    await expect(page.getByRole('heading', { level: 2, name: bg.upload.title })).toBeVisible();
    await noSideScroll('files');
    await nextButton(page).click();
    await goToResults(page);
    await noSideScroll('results, as the form');
    await page.getByRole('button', { name: bg.declaration.viewFields }).click();
    await noSideScroll('results, field by field');
  });
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('after one visit, the whole flow works without internet', async ({ page, context }) => {
    await page.goto('/');
    // Ready means installed, so every file of the site is in the cache.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await context.setOffline(true);
    await page.reload();

    await page.getByRole('button', { name: bg.example.start }).click();
    await goToResults(page);
  });
});

test.describe('after a reload', () => {
  // A coin-to-coin trade needs a euro value from the user. Euro otherwise, so no exchange rate is involved.
  const history = (coin: string) =>
    [
      'User_ID,UTC_Time,Account,Operation,Coin,Change,Remark',
      '1,2026-02-01 10:00:00,Spot,Transaction Spend,EUR,-1000,',
      '1,2026-02-01 10:00:00,Spot,Transaction Buy,BTC,0.05,',
      '1,2026-03-01 10:00:00,Spot,Transaction Spend,BTC,-0.05,',
      `1,2026-03-01 10:00:00,Spot,Transaction Buy,${coin},1,`,
    ].join('\n');
  const t212 = [
    'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
    'Market buy,2026-02-02 10:00:00,US0000000001,ACME,Acme Corp,3,200.00,EUR,600.00,EUR,T1',
  ].join('\n');

  test('the answers are kept, the files are not, and a changed file is asked about again', async ({
    page,
  }) => {
    page.on('dialog', (dialog) => void dialog.accept()); // "leave the page?"
    const add = async (coin: string) => {
      await upload(page, csvFile('binance.csv', history(coin)), csvFile('t212.csv', t212));
      await expect(page.getByText(bg.upload.status.recognized)).toHaveCount(2);
      await nextButton(page).click();
    };
    const value = page.locator('.crypto-value-input');

    await chooseBrokers(page, /Binance/, /Trading 212/);
    await add('ETH');
    await value.fill('1500,50');
    await value.press('Enter');
    await chooseCountry(page, /ACME/, 'US');
    await expect(page.getByText(bg.check.allGood)).toBeVisible();

    const stored = await page.evaluate(() => JSON.stringify(Object.entries(sessionStorage)));
    expect(stored).toContain('1500.50');
    expect(stored).not.toContain('Transaction'); // no row of a file
    expect(stored).not.toContain('T1');

    await page.reload();
    await expect(page.getByText(bg.restored.text)).toBeVisible();
    await page.getByRole('button', { name: /Binance/ }).click();
    await page.getByRole('button', { name: /Trading 212/ }).click();
    await nextButton(page).click();
    await expect(page.getByRole('button', { name: new RegExp(bg.upload.remove) })).toHaveCount(0);
    await add('ETH');
    await expect(page.getByText(bg.check.allGood)).toBeVisible();
    await expect(value).toHaveValue('1500,50');

    // Another file under the same name: its row 4 is another trade, so the old value must not reach it.
    await page.reload();
    await page.getByRole('button', { name: /Binance/ }).click();
    await page.getByRole('button', { name: /Trading 212/ }).click();
    await nextButton(page).click();
    await add('SOL');
    await expect(value).toHaveValue('');
    await expect(nextButton(page)).toBeDisabled();
  });

  test('the kept answers can be deleted', async ({ page }) => {
    page.on('dialog', (dialog) => void dialog.accept());
    await chooseBrokers(page, /Trading 212/);
    await upload(page, csvFile('t212.csv', t212));
    await nextButton(page).click();
    await chooseCountry(page, /ACME/, 'US');
    await expect(page.getByText(bg.check.allGood)).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: bg.restored.clear }).click();
    await expect(page.getByText(bg.restored.text)).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  });
});
