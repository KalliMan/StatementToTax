import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import statementText from '../brokers/revolut/fixtures/account-statement.csv?raw';
import { bg } from '../i18n/bg';
import { format } from '../i18n/format';
import { countryName } from '../lib/countries';
import { chooseCountry } from '../test/chooseCountry';
import App from './App';
import { AppProviders } from './AppProviders';

// A small made-up table in place of the shipped one.
vi.mock('../reference/issuerCountries', async (importOriginal) => {
  const original = await importOriginal<typeof import('../reference/issuerCountries')>();
  return {
    ...original,
    loadIssuerCountries: () =>
      Promise.resolve({
        source: 'SEC EDGAR',
        fetched: '2026-01-01',
        countries: { AAPL: 'IE', MSFT: 'NL' },
        known: {},
      }),
  };
});

const csv = (name: string, text: string) => new File([text], name, { type: 'text/csv' });
const nextButton = () => screen.getByRole('button', { name: bg.nav.next });

describe('country suggestions on the Check step', () => {
  it('shows suggestions without choosing, and accepts only the rows that are still empty', async () => {
    const user = userEvent.setup();
    const withoutDividend = statementText
      .split('\n')
      .filter((line) => !line.includes(',DIVIDEND'))
      .join('\n');
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    );
    await user.click(screen.getByRole('button', { name: /Revolut/ }));
    await user.click(nextButton());
    await user.upload(screen.getByLabelText(bg.upload.choose), csv('account-statement.csv', withoutDividend));
    await screen.findByText(bg.upload.status.recognized);
    await user.click(nextButton());

    const form = (await screen.findByText(bg.check.countriesTitle)).closest('.country-form') as HTMLElement;
    const aapl = within(form).getByLabelText(/AAPL/);
    const msft = within(form).getByLabelText(/MSFT/);
    expect(aapl).toHaveValue('');

    // Opening the list shows the common countries first, then all of them.
    await user.click(aapl);
    const list = screen.getByRole('listbox');
    const groups = within(list).getAllByRole('group');
    expect(groups).toHaveLength(2);
    expect(within(list).getByText(bg.countries.common)).toBeInTheDocument();
    expect(within(list).getByText(bg.countries.all)).toBeInTheDocument();
    expect(within(groups[0]!).getAllByRole('option')).toHaveLength(11);
    expect(within(groups[0]!).getAllByRole('option')[0]).toHaveTextContent(countryName('US', 'bg'));
    await user.keyboard('{Escape}');
    expect(msft).toHaveValue('');

    const line = (country: string) =>
      format(bg.check.suggestion, {
        country: countryName(country, 'bg'),
        source: bg.check.suggestionSources.sec,
      });
    expect(within(form).getByText(line('IE'))).toBeInTheDocument();
    expect(within(form).getByText(line('NL'))).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();

    // The user chooses one row by hand; accepting leaves that choice alone.
    await chooseCountry(user, msft, 'DE');
    await user.click(within(form).getByRole('button', { name: bg.check.acceptSuggestions }));

    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();

    // MSFT keeps the country the user chose (Germany), AAPL got the suggested one (Ireland).
    await user.click(nextButton());
    await user.click(await screen.findByRole('button', { name: bg.declaration.viewFields }));
    await user.click(screen.getByRole('button', { name: /Приложение 8 · Част I(?!I)/ }));
    expect((await screen.findAllByText(new RegExp(countryName('IE', 'bg')))).length).toBeGreaterThan(0);
    expect(screen.getAllByText(new RegExp(countryName('DE', 'bg'))).length).toBeGreaterThan(0);
    expect(screen.queryByText(new RegExp(countryName('NL', 'bg')))).not.toBeInTheDocument();
  });
});
