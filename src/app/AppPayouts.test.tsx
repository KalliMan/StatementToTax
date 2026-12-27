import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { bg } from '../i18n/bg';
import { format } from '../i18n/format';
import App from './App';
import { AppProviders } from './AppProviders';

type User = ReturnType<typeof userEvent.setup>;
const t = bg.manualEntry;
const nextButton = () => screen.getByRole('button', { name: bg.nav.next });
const radio = (kind: keyof typeof bg.check.payoutKinds) =>
  screen.getByRole('radio', { name: bg.check.payoutKinds[kind].label });

/** Types the two made-up payouts in and opens the check step. */
async function typePayouts(user: User) {
  render(
    <AppProviders>
      <App />
    </AppProviders>,
  );
  await user.click(screen.getByRole('button', { name: /Ръчно въвеждане/ }));
  await user.click(nextButton());
  await user.click(screen.getByRole('button', { name: t.kinds.payout }));
  expect(screen.queryByLabelText(t.fields.label)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(t.fields.country)).not.toBeInTheDocument();

  for (const [date, amount] of [
    ['2026-01-12', '500'],
    ['2026-01-09', '300'],
  ] as const) {
    await user.selectOptions(screen.getByLabelText(t.fields.tool), 'content-monetization');
    await user.type(screen.getByLabelText(t.fields.payoutDate), date);
    await user.selectOptions(screen.getByLabelText(t.fields.currency), 'USD');
    await user.type(screen.getByLabelText(t.fields.payoutAmount), amount);
    await user.type(screen.getByLabelText(t.fields.payoutTax), '0');
    await user.click(screen.getByRole('button', { name: t.add }));
  }
  await user.click(nextButton());
  await screen.findByText(bg.check.payoutsTitle);
}

describe('App: Facebook payouts', () => {
  it('waits for the kind of income, then shows Appendix 3, and the answer can be changed', async () => {
    const user = userEvent.setup();
    await typePayouts(user);

    expect(screen.getAllByRole('radio')).toHaveLength(5);
    for (const option of screen.getAllByRole('radio')) expect(option).not.toBeChecked();
    expect(nextButton()).toBeDisabled();

    await user.click(radio('freelance'));
    expect(await screen.findByText(bg.check.allGood)).toBeInTheDocument();
    expect(radio('freelance')).toBeChecked();
    // Nothing but payouts: there are no holdings to check.
    expect(screen.queryByText(bg.check.holdingsMissing)).not.toBeInTheDocument();
    await user.click(nextButton());

    expect(screen.getByRole('heading', { level: 2, name: bg.declaration.app3.title })).toBeInTheDocument();
    expect(screen.getAllByText('685,33').length).toBeGreaterThan(0);
    expect(screen.getAllByText('514,00').length).toBeGreaterThan(0);
    expect(screen.getByText(bg.openQuestions['creator-income-kind'].title)).toBeInTheDocument();

    // The field view: the first section is the current one.
    await user.click(screen.getByRole('button', { name: bg.declaration.viewFields }));
    expect(screen.getByRole('button', { name: new RegExp(bg.results.sections.app3) })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByText(format(bg.results.progress, { done: 0, total: 5 }))).toBeInTheDocument();
  });

  it("only lists a trader's payouts, with nothing to type in", async () => {
    const user = userEvent.setup();
    await typePayouts(user);
    await user.click(radio('business'));
    await screen.findByText(bg.check.allGood);
    await user.click(nextButton());

    expect(screen.getByRole('heading', { level: 3, name: bg.results.businessTitle })).toBeInTheDocument();
    expect(screen.getByText(/09\.01\.2026 · .*: 300 USD = 257,69 €/)).toBeInTheDocument();
    expect(screen.getByText(/30 юни 2027/)).toBeInTheDocument();
    expect(screen.getByText(bg.openQuestions['creator-income-kind'].title)).toBeInTheDocument();
    expect(screen.queryByText(format(bg.results.nothingToDeclare, { year: 2026 }))).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: bg.declaration.viewFields })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: bg.nav.downloadCsv })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
