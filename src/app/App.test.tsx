import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import statementText from '../brokers/revolut/fixtures/account-statement.csv?raw';
import pnlUsdText from '../brokers/revolut/fixtures/pnl-usd.csv?raw';
import { bg } from '../i18n/bg';
import { en } from '../i18n/en';
import { format } from '../i18n/format';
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

  it('shows the disabled brokers as coming soon and the download steps of the chosen one', async () => {
    const user = userEvent.setup();
    renderApp();

    expect(screen.getByRole('button', { name: /E\*Trade/ })).toBeDisabled();
    expect(screen.getByText(bg.brokerPick.comingBrokers, { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(bg.brokers.revolut.howTo[0]!)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Revolut/ }));

    expect(screen.getByText(bg.brokers.revolut.howTo[0]!)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Revolut/ })).toHaveAttribute('aria-pressed', 'true');
    expect(nextButton()).toBeEnabled();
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
    // the value is in the form and again in the explanation panel
    expect(screen.getAllByText('213,91')).toHaveLength(2);
    expect(screen.getAllByText(bg.results.fields.salePrice)).toHaveLength(2);
    // the open question that affected the numbers is listed
    expect(screen.getByText(bg.openQuestions['leva-cost-rounding'].title)).toBeInTheDocument();
    // the explanation of the first field is open and names the file row
    expect(screen.getByText(/ред 6/)).toBeInTheDocument();

    const [firstCopy] = screen.getAllByRole('button', { name: bg.results.copy });
    await user.click(firstCopy!);
    expect(writeText).toHaveBeenCalledWith('213.91');
    expect(screen.getAllByRole('button', { name: bg.results.entered })).toHaveLength(1);

    // pressing it again takes the mark away
    await user.click(screen.getByRole('button', { name: bg.results.entered }));
    expect(screen.queryByRole('button', { name: bg.results.entered })).not.toBeInTheDocument();
    expect(writeText).toHaveBeenCalledTimes(1);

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

    await user.click(screen.getAllByRole('button', { name: bg.results.copy })[0]!);

    expect(await screen.findByText(bg.results.copyFailed)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: bg.results.entered })).toHaveAttribute('aria-pressed', 'true');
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
    const selects = within(form).getAllByRole('combobox');
    expect(selects).toHaveLength(2);
    await user.selectOptions(selects[0]!, 'US');
    await user.selectOptions(await within(form).findByLabelText(/MSFT/), 'US');

    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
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
});
