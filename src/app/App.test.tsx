import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import statementText from '../brokers/revolut/fixtures/account-statement.csv?raw';
import pnlUsdText from '../brokers/revolut/fixtures/pnl-usd.csv?raw';
import { entriesToJson } from '../brokers/manual';
import type { ManualEntry } from '../brokers/manual';
import { bg } from '../i18n/bg';
import { en } from '../i18n/en';
import { format } from '../i18n/format';
import { countryName } from '../lib/countries';
import { chooseCountry } from '../test/chooseCountry';
import App from './App';
import { AppProviders } from './AppProviders';

function renderApp() {
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  );
}

const csv = (name: string, text: string) => new File([text], name, { type: 'text/csv' });
const nextButton = () => screen.getByRole('button', { name: bg.nav.next });

async function chooseRevolutAndGoToUpload(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /Revolut/ }));
  await user.click(nextButton());
}

describe('App', () => {
  it('renders the Bulgarian first step by default', () => {
    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: bg.home.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: bg.brokerPick.title })).toBeInTheDocument();
    expect(screen.getByText(bg.app.privacyBadge)).toBeInTheDocument();
    expect(screen.getByText('Данъчна година 2026 · България')).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });

  it('explains on the first step who the site is for, naming every available broker', () => {
    renderApp();

    const intro = screen.getByRole('list', { name: bg.intro.label });
    expect(intro).toHaveTextContent('Revolut, E*Trade, Trading 212, Interactive Brokers, Binance или KuCoin');
    expect(within(intro).getByRole('link', { name: bg.intro.safeLink })).toHaveAttribute(
      'href',
      '/nasoki/sigurnost/',
    );
    expect(within(intro).getByRole('link', { name: bg.intro.guidesLink })).toHaveAttribute(
      'href',
      '/nasoki/',
    );
  });

  it('shows the intro only on the first step', async () => {
    const user = userEvent.setup();
    renderApp();

    await chooseRevolutAndGoToUpload(user);

    expect(screen.queryByRole('list', { name: bg.intro.label })).not.toBeInTheDocument();
  });

  it('links the privacy badge and the footer to the safety page', () => {
    renderApp();

    expect(screen.getByRole('link', { name: bg.app.privacyBadge })).toHaveAttribute(
      'href',
      '/nasoki/sigurnost/',
    );
    expect(screen.getByRole('link', { name: bg.footer.safety })).toHaveAttribute(
      'href',
      '/nasoki/sigurnost/',
    );
  });

  it('links the footer to the contact page', () => {
    renderApp();

    expect(screen.getByRole('link', { name: bg.footer.contact })).toHaveAttribute('href', '/contact/');
  });

  it('switches to English when EN is clicked', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'EN' }));

    expect(screen.getByRole('heading', { level: 1, name: en.home.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: en.brokerPick.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.lang).toBe('en');
  });

  it('throws when rendered without the providers', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<App />)).toThrow('useLanguageContext must be used inside LanguageContextProvider');
    consoleError.mockRestore();
  });

  it('shows the broker cards on step 1, with no download steps', async () => {
    const user = userEvent.setup();
    renderApp();

    for (const name of [/Revolut/, /E\*Trade/, /Trading 212/, /Interactive Brokers/, /Ръчно въвеждане/]) {
      expect(screen.getByRole('button', { name })).toBeEnabled();
    }

    await user.click(screen.getByRole('button', { name: /Revolut/ }));

    expect(screen.getByRole('button', { name: /Revolut/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(bg.brokers.revolut.howTo[0]!)).not.toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
  });

  it('shows the download steps on the Files page for the chosen brokers only', async () => {
    const user = userEvent.setup();
    renderApp();

    const etrade = screen.getByRole('button', { name: /E\*Trade/ });
    expect(etrade).toBeEnabled();
    await user.click(etrade);
    expect(etrade).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(bg.brokers.etrade.howTo[0]!)).not.toBeInTheDocument();
    expect(nextButton()).toBeEnabled();

    await user.click(nextButton());
    expect(screen.getByRole('heading', { level: 2, name: bg.upload.title })).toBeInTheDocument();
    for (const step of bg.brokers.etrade.howTo) expect(screen.getByText(step)).toBeInTheDocument();
    expect(screen.queryByText(bg.brokers.revolut.howTo[0]!)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: bg.nav.back }));
    await user.click(screen.getByRole('button', { name: /Revolut/ }));
    await user.click(nextButton());
    expect(screen.getByText(bg.brokers.revolut.howTo[0]!)).toBeInTheDocument();
    expect(screen.getByText(bg.brokers.etrade.howTo[0]!)).toBeInTheDocument();
  });

  it('lets the user pick Trading 212 and Interactive Brokers and shows their download steps', async () => {
    const user = userEvent.setup();
    renderApp();

    const trading212 = screen.getByRole('button', { name: /Trading 212/ });
    const ibkr = screen.getByRole('button', { name: /Interactive Brokers/ });
    await user.click(trading212);
    await user.click(ibkr);
    expect(trading212).toHaveAttribute('aria-pressed', 'true');
    expect(ibkr).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(bg.brokers.trading212.howTo[0]!)).not.toBeInTheDocument();
    // Both readers are not yet checked on real files: their cards say "Демо", the others do not.
    expect(within(trading212).getByText(bg.brokerPick.demo)).toBeInTheDocument();
    expect(within(ibkr).getByText(bg.brokerPick.demo)).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /Revolut/ })).queryByText(bg.brokerPick.demo),
    ).not.toBeInTheDocument();

    await user.click(nextButton());
    for (const broker of ['Trading 212', 'Interactive Brokers']) {
      expect(screen.getByText(format(bg.upload.demoTitle, { broker }))).toBeInTheDocument();
    }
    // The last step is the same sentence for both brokers.
    for (const step of [...bg.brokers.trading212.howTo, ...bg.brokers.ibkr.howTo]) {
      expect(screen.getAllByText(step).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(bg.brokers.revolut.howTo[0]!)).not.toBeInTheDocument();
  });

  it('explains on the Files page why the whole history is needed, for every broker choice', async () => {
    for (const broker of [/Revolut/, /E\*Trade/, /Ръчно въвеждане/]) {
      const user = userEvent.setup();
      const { unmount } = renderApp();
      expect(screen.queryByText(bg.upload.historyTitle)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: broker }));
      await user.click(nextButton());
      expect(screen.getByText(bg.upload.historyTitle)).toBeInTheDocument();
      expect(screen.getByText(bg.upload.historyText)).toBeInTheDocument();
      unmount();
    }
  });

  it('offers the history start date for E*Trade only, and refuses a date from the tax year on', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: /Revolut/ }));
    await user.click(nextButton());
    expect(screen.queryByLabelText(bg.historyStart.label)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: bg.nav.back }));

    await user.click(screen.getByRole('button', { name: /E\*Trade/ }));
    await user.click(nextButton());
    const field = screen.getByLabelText(bg.historyStart.label);
    expect(screen.getByText(bg.historyStart.hint)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: bg.historyStart.remove })).not.toBeInTheDocument();

    fireEvent.change(field, { target: { value: '2026-01-01' } });
    expect(screen.getByRole('alert')).toHaveTextContent(format(bg.historyStart.errorTooLate, { year: 2026 }));
    expect(field).toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(field, { target: { value: '2025-03-01' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: bg.historyStart.remove }));
    expect(field).toHaveValue('');
  });

  it('walks the whole flow with the Revolut fixtures and copies a value', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    expect(screen.getByRole('heading', { level: 2, name: bg.upload.title })).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();

    await user.upload(screen.getByLabelText(bg.upload.choose), [
      csv('account-statement.csv', statementText),
      csv('pnl-usd.csv', pnlUsdText),
    ]);
    expect(await screen.findAllByText(bg.upload.status.recognized)).toHaveLength(2);
    expect(nextButton()).toBeEnabled();

    await user.click(nextButton());
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();

    await user.click(nextButton());
    // nothing is explained until a cell is clicked
    expect(screen.getAllByText('213,91')).toHaveLength(1);
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '213,91' }));
    // the value is in the form and again in the explanation panel
    expect(screen.getAllByText('213,91')).toHaveLength(2);
    expect(screen.getAllByText(bg.results.fields.salePrice)).toHaveLength(2);
    // the open question that affected the numbers is listed
    expect(screen.getByText(bg.openQuestions['leva-cost-rounding'].title)).toBeInTheDocument();
    // the explanation of the clicked field is open and names the file row
    expect(screen.getAllByText(/^Файл .+, ред 6$/).length).toBeGreaterThan(0);

    const copySalePrice = format(bg.declaration.copyCell, { label: bg.results.fields.salePrice });
    await user.click(screen.getByRole('button', { name: copySalePrice }));
    expect(writeText).toHaveBeenCalledWith('213.91');
    expect(screen.getByRole('button', { name: copySalePrice })).toHaveAttribute('aria-pressed', 'true');

    // pressing it again takes the mark away
    await user.click(screen.getByRole('button', { name: copySalePrice }));
    expect(screen.getByRole('button', { name: copySalePrice })).toHaveAttribute('aria-pressed', 'false');
    expect(writeText).toHaveBeenCalledTimes(1);

    // the other view lists the same fields one by one
    await user.click(screen.getByRole('button', { name: bg.declaration.viewFields }));
    await user.click(screen.getByRole('button', { name: /Приложение 8 · Част I(?!I)/ }));
    expect((await screen.findAllByText(/AAPL/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/MSFT/).length).toBeGreaterThan(0);
  });

  it('marks a field as entered even when the clipboard refuses, and says so', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    await user.upload(screen.getByLabelText(bg.upload.choose), [
      csv('account-statement.csv', statementText),
      csv('pnl-usd.csv', pnlUsdText),
    ]);
    await screen.findAllByText(bg.upload.status.recognized);
    await user.click(nextButton());
    await screen.findByText(bg.check.allGood);
    await user.click(nextButton());

    const copySalePrice = format(bg.declaration.copyCell, { label: bg.results.fields.salePrice });
    await user.click(screen.getByRole('button', { name: copySalePrice }));

    expect(await screen.findByText(bg.results.copyFailed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: copySalePrice })).toHaveAttribute('aria-pressed', 'true');
  });

  it('asks for the country of a security the files do not name, then goes on', async () => {
    const user = userEvent.setup();
    const withoutDividend = statementText
      .split('\n')
      .filter((line) => !line.includes(',DIVIDEND'))
      .join('\n');
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    await user.upload(screen.getByLabelText(bg.upload.choose), csv('account-statement.csv', withoutDividend));
    await screen.findByText(bg.upload.status.recognized);
    await user.click(nextButton());

    expect(await screen.findByText(bg.check.countriesTitle)).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();

    const form = screen.getByText(bg.check.countriesTitle).closest('.country-form') as HTMLElement;
    const pickers = within(form).getAllByRole('combobox');
    expect(pickers).toHaveLength(2);
    expect(pickers[0]).toHaveValue('');

    // An answered row stays in the form and shows the chosen country.
    await chooseCountry(user, pickers[0]!, 'US');
    expect(within(form).getAllByRole('combobox')).toHaveLength(2);
    expect(within(form).getByLabelText(/AAPL/)).toHaveValue(countryName('US', 'bg'));
    expect(nextButton()).toBeDisabled();

    await chooseCountry(user, await within(form).findByLabelText(/MSFT/), 'US');

    // With every row answered, the holdings table has a picker for each share and the form is gone, so no share
    // is asked twice.
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(screen.queryByText(bg.check.countriesTitle)).not.toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
    const tablePicker = (symbol: string) =>
      screen.getByRole('combobox', { name: `${bg.check.holdingsColumns.country}: ${symbol}` });
    expect(tablePicker('AAPL')).toHaveValue(countryName('US', 'bg'));
    expect(tablePicker('MSFT')).toHaveValue(countryName('US', 'bg'));

    // A choice can be changed in the table afterwards.
    await chooseCountry(user, tablePicker('MSFT'), 'IE');
    await waitFor(() => expect(tablePicker('MSFT')).toHaveValue(countryName('IE', 'bg')));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(tablePicker('AAPL')).toHaveValue(countryName('US', 'bg'));

    // The results page lists the chosen countries and leads back to the check page.
    await user.click(nextButton());
    const box = (await screen.findByText(bg.results.countriesChosen)).closest(
      '.chosen-countries',
    ) as HTMLElement;
    expect(within(box).getByText(`AAPL · ${countryName('US', 'bg')}`)).toBeInTheDocument();
    expect(within(box).getByText(`MSFT · ${countryName('IE', 'bg')}`)).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: bg.results.changeCountries }));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(tablePicker('MSFT')).toHaveValue(countryName('IE', 'bg'));

    // Clearing an asked row makes it unanswered again: the form comes back and the next step is closed.
    await user.click(
      within(tablePicker('MSFT').closest('td') as HTMLElement).getByRole('button', {
        name: bg.countries.clear,
      }),
    );
    const form2 = (await screen.findByText(bg.check.countriesTitle)).closest('.country-form') as HTMLElement;
    expect(within(form2).getByLabelText(/MSFT/)).toHaveValue('');
    expect(nextButton()).toBeDisabled();
  });

  it('changes a country that the files gave, in the holdings table, and goes back to the files by clearing it', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('button', { name: bg.example.start }));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(screen.queryByText(bg.check.countriesTitle)).not.toBeInTheDocument();

    const picker = () => screen.getByRole('combobox', { name: `${bg.check.holdingsColumns.country}: AAPL` });
    const cell = () => picker().closest('td') as HTMLElement;
    expect(picker()).toHaveValue(countryName('US', 'bg'));
    expect(within(cell()).getByText(bg.check.countryFromFiles)).toBeInTheDocument();

    await chooseCountry(user, picker(), 'IE');
    await waitFor(() => expect(picker()).toHaveValue(countryName('IE', 'bg')));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(within(cell()).getByText(bg.check.countryChosen)).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();

    // The result uses the chosen country and lists it as a choice of the user.
    await user.click(nextButton());
    const box = (await screen.findByText(bg.results.countriesChosen)).closest(
      '.chosen-countries',
    ) as HTMLElement;
    expect(within(box).getByText(`AAPL · ${countryName('IE', 'bg')}`)).toBeInTheDocument();
    await user.click(within(box).getByRole('button', { name: bg.results.changeCountries }));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();

    // Clearing the picker removes the choice and brings back the country from the files.
    await user.click(within(cell()).getByRole('button', { name: bg.countries.clear }));
    await waitFor(() => expect(picker()).toHaveValue(countryName('US', 'bg')));
    expect(within(cell()).getByText(bg.check.countryFromFiles)).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
  });

  it('runs the made-up example from step 1 to the results, with a banner, and leaves it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: bg.example.start }));

    expect(await screen.findByText(bg.example.banner)).toBeInTheDocument();
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(screen.queryByText(bg.check.countriesTitle)).not.toBeInTheDocument();
    await user.click(nextButton());
    expect(await screen.findByRole('button', { name: bg.declaration.viewForm })).toBeInTheDocument();
    expect(screen.getByText(bg.example.banner)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: bg.example.leave }));
    expect(screen.getByRole('heading', { level: 2, name: bg.brokerPick.title })).toBeInTheDocument();
    expect(screen.queryByText(bg.example.banner)).not.toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });

  it('lists the shares held on 31 December with their purchase years, and leads back to the files', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: bg.example.start }));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();

    const heading = screen.getByRole('heading', { name: format(bg.check.holdingsTitle, { year: 2026 }) });
    const section = heading.closest('section') as HTMLElement;
    const table = within(section).getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThan(0);
    const aapl = rows.find((row) => within(row).queryByText('AAPL') !== null) as HTMLElement;
    expect(within(aapl).getByText('2025')).toBeInTheDocument();
    expect(within(section).getByText(bg.check.holdingsMissing)).toBeInTheDocument();

    await user.click(within(section).getByRole('button', { name: bg.check.addMissing }));
    expect(screen.getByRole('heading', { level: 2, name: bg.upload.title })).toBeInTheDocument();
  });

  it('says so when no shares are held on 31 December', async () => {
    const user = userEvent.setup();
    const statement = [
      'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
      '2026-01-05T10:00:00.000Z,,CASH TOP-UP,,,USD 1000,USD,1.16',
      '2026-01-06T10:00:00.000Z,ACME,BUY - MARKET,2,USD 100.00,USD 200.00,USD,1.16',
      '2026-02-06T10:00:00.000Z,ACME,SELL - MARKET,2,USD 110.00,USD 220.00,USD,1.16',
      '',
    ].join('\n');
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    await user.upload(screen.getByLabelText(bg.upload.choose), csv('account-statement.csv', statement));
    await screen.findByText(bg.upload.status.recognized);
    await user.click(nextButton());

    expect(await screen.findByText(format(bg.check.noHoldings, { year: 2026 }))).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  describe('while the tax year is not over', () => {
    const statement = [
      'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
      '2026-01-05T10:00:00.000Z,,CASH TOP-UP,,,USD 1000,USD,1.16',
      '2026-01-06T10:00:00.000Z,ACME,BUY - MARKET,2,USD 100.00,USD 200.00,USD,1.16',
      '2026-02-06T10:00:00.000Z,ACME,SELL - MARKET,2,USD 110.00,USD 220.00,USD,1.16',
      '',
    ].join('\n');
    const title = format(bg.yearNotice.title, { year: 2026 });

    async function toCheck(user: ReturnType<typeof userEvent.setup>, text: string) {
      renderApp();
      await chooseRevolutAndGoToUpload(user);
      await user.upload(screen.getByLabelText(bg.upload.choose), csv('account-statement.csv', text));
      await screen.findByText(bg.upload.status.recognized);
      await user.click(nextButton());
      await screen.findByText(bg.check.allGood);
    }

    it('says that the numbers are preliminary, on the check page and with the results', async () => {
      vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
      const user = userEvent.setup();
      await toCheck(user, statement);

      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByText(format(bg.check.noHoldingsToDate, { date: '22.12.2026' }))).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: format(bg.check.holdingsTitleToDate, { date: '22.12.2026' }) }),
      ).toBeInTheDocument();

      await user.click(nextButton());
      await screen.findByRole('button', { name: bg.declaration.viewForm });
      expect(screen.getByText(title)).toBeInTheDocument();
    });

    it('shows no notice and the year-end titles once the year is over', async () => {
      const user = userEvent.setup();
      await toCheck(user, statement);

      expect(screen.queryByText(title)).not.toBeInTheDocument();
      expect(screen.getByText(format(bg.check.noHoldings, { year: 2026 }))).toBeInTheDocument();
    });

    it('treats the made-up example as a finished year', async () => {
      vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
      const user = userEvent.setup();
      renderApp();
      await user.click(screen.getByRole('button', { name: bg.example.start }));
      await screen.findByText(bg.check.allGood);

      expect(screen.queryByText(title)).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: format(bg.check.holdingsTitle, { year: 2026 }) }),
      ).toBeInTheDocument();
    });
  });

  describe('the same ticker at two brokers', () => {
    const revolutStatement = [
      'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
      '2026-01-02T09:00:00.000Z,,CASH TOP-UP,,,EUR 900,EUR,1.00',
      '2026-01-05T15:00:00.000Z,ACME,BUY - MARKET,2,EUR 100.00,EUR 200.00,EUR,1.00',
      '',
    ].join('\n');
    const t212 = [
      'Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Total,Currency (Total),ID',
      'Market buy,2026-02-02 10:00:00,US0000000001,ACME,Acme Corp,3,200.00,EUR,600.00,EUR,T1',
      '',
    ].join('\n');
    const t = bg.check;

    async function toCheck(user: ReturnType<typeof userEvent.setup>) {
      renderApp();
      await user.click(screen.getByRole('button', { name: /Revolut/ }));
      await user.click(screen.getByRole('button', { name: /Trading 212/ }));
      await user.click(nextButton());
      await user.upload(screen.getByLabelText(bg.upload.choose), [
        csv('account-statement.csv', revolutStatement),
        csv('t212.csv', t212),
      ]);
      await waitFor(() => expect(screen.getAllByText(bg.upload.status.recognized)).toHaveLength(2));
      await user.click(nextButton());
      await screen.findByRole('heading', { name: t.securitiesTitle });
    }

    it('waits for the confirmation of the preselected answer, then lets it be changed', async () => {
      const user = userEvent.setup();
      await toCheck(user);

      const same = screen.getByRole('radio', {
        name: format(t.securitySame, { target: 'ACME от Trading 212 (ISIN US0000000001)' }),
      });
      expect(same).toBeChecked();
      expect(nextButton()).toBeDisabled();
      await user.click(screen.getByRole('button', { name: t.migrationConfirm }));
      await chooseCountry(user, await screen.findByRole('combobox', { name: /ACME/ }), 'US');
      expect(await screen.findByText(t.allGood)).toBeInTheDocument();
      expect(same).toBeChecked();

      // Another security: applies at once, and it needs its own country.
      await user.click(screen.getByRole('radio', { name: t.securitySeparate }));
      expect(await screen.findByRole('combobox', { name: 'ACME (revolut)' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t.migrationConfirm })).not.toBeInTheDocument();
      expect(nextButton()).toBeDisabled();
    });

    it('offers to join two securities, and to undo it', async () => {
      const user = userEvent.setup();
      await toCheck(user);
      await user.click(screen.getByRole('radio', { name: t.securitySeparate }));
      await user.click(screen.getByRole('button', { name: t.migrationConfirm }));

      await user.click(await screen.findByText(t.joinSummary));
      const join = screen.getByRole('button', { name: t.joinButton });
      expect(join).toBeDisabled();
      await user.selectOptions(screen.getByLabelText(t.joinFirst), 'broker:revolut|ACME');
      await user.selectOptions(screen.getByLabelText(t.joinSecond), 'isin:US0000000001');
      await user.click(join);

      expect(await screen.findByText(t.joinedTitle)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.joinRemove }));
      await waitFor(() => expect(screen.queryByText(t.joinedTitle)).not.toBeInTheDocument());
    });

    it('has no preselected answer to confirm when there are two ISINs', async () => {
      const user = userEvent.setup();
      const other = t212.replace('US0000000001', 'US0000000002').replace('T1', 'T2');
      renderApp();
      await user.click(screen.getByRole('button', { name: /Trading 212/ }));
      await user.click(nextButton());
      await user.upload(screen.getByLabelText(bg.upload.choose), [
        csv('t212.csv', t212),
        csv('t212-other.csv', other),
      ]);
      await waitFor(() => expect(screen.getAllByText(bg.upload.status.recognized)).toHaveLength(2));
      await user.click(nextButton());

      const confirm = await screen.findByRole('button', { name: t.migrationConfirm });
      expect(confirm).toBeDisabled();
      expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toEqual([]);
      await user.click(screen.getByRole('radio', { name: t.securitySeparate }));
      expect(confirm).toBeEnabled();
    });
  });

  it('warns on the check page when the Revolut statement starts with a trade, not a top-up', async () => {
    const user = userEvent.setup();
    const statement = [
      'Date,Ticker,Type,Quantity,Price per share,Total Amount,Currency,FX Rate',
      '2026-01-06T10:00:00.000Z,ACME,BUY - MARKET,2,USD 100.00,USD 200.00,USD,1.16',
      '2026-02-06T10:00:00.000Z,ACME,SELL - MARKET,2,USD 110.00,USD 220.00,USD,1.16',
      '',
    ].join('\n');
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    await user.upload(screen.getByLabelText(bg.upload.choose), csv('account-statement.csv', statement));
    await screen.findByText(bg.upload.status.recognized);
    await user.click(nextButton());

    expect(
      await screen.findByText(format(bg.issues['revolut-statement-may-be-partial'], { date: '2026-01-06' })),
    ).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
  });

  it('refuses a PDF with the clear message and keeps Next disabled', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderApp();

    await chooseRevolutAndGoToUpload(user);
    await user.upload(
      screen.getByLabelText(bg.upload.choose),
      new File(['%PDF-1.7\nbinary'], 'statement.pdf', { type: 'application/pdf' }),
    );

    expect(await screen.findByText(bg.upload.status.pdf)).toBeInTheDocument();
    expect(screen.getByText(format(bg.issues['file-is-pdf'], { file: 'statement.pdf' }))).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: new RegExp(bg.upload.remove) }));
    expect(screen.queryByText(bg.upload.status.pdf)).not.toBeInTheDocument();
  });

  describe('manual entry', () => {
    type User = ReturnType<typeof userEvent.setup>;
    const t = bg.manualEntry;

    async function chooseManualAndGoToUpload(user: User) {
      await user.click(screen.getByRole('button', { name: /Ръчно въвеждане/ }));
      await user.click(nextButton());
    }

    async function fillCommon(user: User, date: string) {
      await user.type(screen.getByLabelText(t.fields.label), 'ACME');
      await chooseCountry(user, screen.getByLabelText(t.fields.country), 'US');
      await user.type(screen.getByLabelText(t.fields.date), date);
      await user.selectOptions(screen.getByLabelText(t.fields.currency), 'USD');
    }

    it('is selectable at the first step and opens the panel at the second', async () => {
      const user = userEvent.setup();
      renderApp();
      expect(screen.getByRole('button', { name: /Ръчно въвеждане/ })).toBeEnabled();
      await chooseManualAndGoToUpload(user);
      expect(screen.getByRole('heading', { level: 3, name: t.title })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: t.open })).not.toBeInTheDocument();
      expect(nextButton()).toBeDisabled();
    });

    it('opens the panel from the button when a file broker was chosen', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseRevolutAndGoToUpload(user);
      expect(screen.queryByRole('heading', { level: 3, name: t.title })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t.open }));
      expect(screen.getByRole('heading', { level: 3, name: t.title })).toBeInTheDocument();
    });

    it('shows the error under a field, links it with aria-describedby, and adds nothing', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseManualAndGoToUpload(user);

      await user.click(screen.getByRole('button', { name: t.add }));

      const label = screen.getByLabelText(t.fields.label);
      expect(label).toHaveAttribute('aria-invalid', 'true');
      expect(label).toHaveAccessibleDescription(t.errors.required);
      expect(label).toHaveFocus();
      expect(screen.getByLabelText(t.fields.country)).toHaveAccessibleDescription(t.errors.unknownCountry);
      expect(screen.getByText(t.empty)).toBeInTheDocument();
      expect(nextButton()).toBeDisabled();
    });

    it('enters a purchase and a sale by hand and explains the result by entry number', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseManualAndGoToUpload(user);

      await fillCommon(user, '2026-01-05');
      await user.type(screen.getByLabelText(t.fields.quantity), '10');
      await user.type(screen.getByLabelText(t.fields.totalCost), '1000');
      await user.click(screen.getByRole('button', { name: t.add }));
      expect(screen.queryByText(t.empty)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: t.kinds.sale }));
      await fillCommon(user, '2026-01-12');
      await user.type(screen.getByLabelText(t.fields.quantity), '4');
      await user.type(screen.getByLabelText(t.fields.proceeds), '480');
      await user.click(screen.getByRole('button', { name: t.add }));

      const table = screen.getByRole('table');
      expect(within(table).getAllByRole('row')).toHaveLength(3); // header and two entries
      expect(nextButton()).toBeEnabled();

      await user.click(nextButton());
      expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
      await user.click(nextButton());

      expect(screen.getAllByText('410,54').length).toBeGreaterThan(0);
      await user.click(screen.getAllByRole('button', { name: '410,54' })[0]!);
      expect(screen.getByText(/Ръчно въведено, запис 2/)).toBeInTheDocument();
    });

    it('adds a split with only a ticker, a date and the ratio, and shows it as from → to', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseManualAndGoToUpload(user);

      await user.click(screen.getByRole('button', { name: t.kinds.split }));
      expect(screen.queryByLabelText(t.fields.country)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(t.fields.currency)).not.toBeInTheDocument();
      expect(screen.getByText(t.splitHint)).toBeInTheDocument();

      await user.type(screen.getByLabelText(t.fields.label), 'ACME');
      await user.type(screen.getByLabelText(t.fields.date), '2026-03-02');
      await user.type(screen.getByLabelText(t.fields.splitFrom), '2');
      await user.type(screen.getByLabelText(t.fields.splitTo), '2');
      await user.click(screen.getByRole('button', { name: t.add }));
      expect(screen.getByLabelText(t.fields.splitTo)).toHaveAccessibleDescription(t.errors.splitSame);

      await user.clear(screen.getByLabelText(t.fields.splitTo));
      await user.type(screen.getByLabelText(t.fields.splitTo), '10');
      await user.click(screen.getByRole('button', { name: t.add }));

      const row = within(screen.getByRole('table')).getAllByRole('row')[1]!;
      expect(within(row).getByText(t.kinds.split)).toBeInTheDocument();
      expect(within(row).getByText('2 → 10')).toBeInTheDocument();
    });

    it('edits an entry and removes another', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseManualAndGoToUpload(user);
      await fillCommon(user, '2026-01-05');
      await user.type(screen.getByLabelText(t.fields.quantity), '10');
      await user.type(screen.getByLabelText(t.fields.totalCost), '1000');
      await user.click(screen.getByRole('button', { name: t.add }));

      await user.click(screen.getByRole('button', { name: new RegExp(t.edit) }));
      expect(screen.getByLabelText(t.fields.label)).toHaveValue('ACME');
      await user.clear(screen.getByLabelText(t.fields.totalCost));
      await user.type(screen.getByLabelText(t.fields.totalCost), '1234,5');
      await user.click(screen.getByRole('button', { name: t.save }));
      expect(within(screen.getByRole('table')).getByText(/^1\s234,5$/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: new RegExp(t.remove) }));
      expect(screen.getByText(t.empty)).toBeInTheDocument();
      expect(nextButton()).toBeDisabled();
    });

    it('loads entries from a saved file and refuses a broken one', async () => {
      const user = userEvent.setup();
      renderApp();
      await chooseManualAndGoToUpload(user);

      const saved: ManualEntry[] = [
        {
          id: 'x',
          kind: 'lot',
          label: 'DSK1',
          country: 'LU',
          instrumentKind: 'fund',
          date: '2025-03-14',
          currency: 'EUR',
          quantity: '10',
          totalCost: '1234.50',
        },
      ];
      await user.upload(
        screen.getByLabelText(t.loadFile),
        new File([entriesToJson(saved)], 'manual.json', { type: 'application/json' }),
      );
      expect(await within(await screen.findByRole('table')).findByText('DSK1')).toBeInTheDocument();
      expect(nextButton()).toBeEnabled();

      await user.upload(
        screen.getByLabelText(t.loadFile),
        new File(['{"format":"other"}'], 'broken.json', { type: 'application/json' }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(t.loadErrors.invalidFile);
      // the entries that were there stay
      expect(within(screen.getByRole('table')).getByText('DSK1')).toBeInTheDocument();
    });
  });
});
