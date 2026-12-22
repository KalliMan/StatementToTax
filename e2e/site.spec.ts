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
