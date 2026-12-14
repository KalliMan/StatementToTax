import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import statementText from '../brokers/revolut/fixtures/account-statement.csv?raw';
import { bg } from '../i18n/bg';
import { format } from '../i18n/format';
import { countryName } from '../lib/countries';
import App from './App';
import { AppProviders } from './AppProviders';

// No mock here: the shipped tables are used, so this checks the list of well-known companies end to end.
const csv = (name: string, text: string) => new File([text], name, { type: 'text/csv' });
const nextButton = () => screen.getByRole('button', { name: bg.nav.next });

describe('country suggestion from the list of well-known companies', () => {
  it('offers the United States for a held instrument with the ticker AAPL', async () => {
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
    expect(within(form).getByLabelText(/AAPL/)).toHaveValue('');
    const line = format(bg.check.suggestion, {
      country: countryName('US', 'bg'),
      source: bg.check.suggestionSources.list,
    });
    expect(within(form).getAllByText(line).length).toBeGreaterThan(0);
    expect(bg.check.suggestionSources.list).toBe('списък на известни компании');
  });
});
