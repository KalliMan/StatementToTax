import { useEffect } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../app/AppProviders';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { bg } from '../../i18n/bg';
import { format } from '../../i18n/format';
import { fixtureResult } from './fixtureResult';
import type { OkCalcResult } from '../../lib/resultSections';
import { ResultsStep } from './ResultsStep';

let result: OkCalcResult;

beforeAll(async () => {
  result = await fixtureResult();
});

function Harness({ outcome }: { outcome: OkCalcResult }) {
  const { calculationFinished } = useWizardContext();
  useEffect(() => {
    calculationFinished({ status: 'ok', result: outcome, issues: [], countryQuestions: [] });
  }, [calculationFinished, outcome]);
  return <ResultsStep />;
}

const renderResults = (outcome: OkCalcResult = result) =>
  render(
    <AppProviders>
      <Harness outcome={outcome} />
    </AppProviders>,
  );

describe('BeforeYouStart', () => {
  it('shows the title and the items that apply', async () => {
    renderResults();

    const panel = (await screen.findByText(bg.beforeStart.title)).closest('details')!;
    expect(panel).toHaveAttribute('open');
    expect(within(panel).getAllByRole('checkbox')).toHaveLength(9);
    expect(
      within(panel).getByText(format(bg.beforeStart.items.rowsPart3, { rows: 'ред 5 и ред 8' })),
    ).toBeInTheDocument();
    expect(within(panel).getByText(bg.beforeStart.items.app8NoTax)).toBeInTheDocument();
  });

  it('ticks and unticks an item', async () => {
    const user = userEvent.setup();
    renderResults();
    await screen.findByText(bg.beforeStart.title);

    const checkbox = screen.getByRole('checkbox', { name: bg.beforeStart.items.otherIncome });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
  });

  it('opens and closes the picture of the form under an item', async () => {
    const user = userEvent.setup();
    renderResults();
    await screen.findByText(bg.beforeStart.title);

    const [toggle] = screen.getAllByRole('button', { name: bg.illustrations.show });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(bg.illustrations.caption)).not.toBeInTheDocument();

    await user.click(toggle!);
    expect(screen.getByText(bg.illustrations.caption)).toBeInTheDocument();
    expect(screen.getAllByText('Х')).toHaveLength(2);
    expect(screen.getByRole('button', { name: bg.illustrations.hide })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: bg.illustrations.hide }));
    expect(screen.queryByText(bg.illustrations.caption)).not.toBeInTheDocument();
  });

  it('is shown in the field view too, and not when there is nothing to declare', async () => {
    const user = userEvent.setup();
    const view = renderResults();
    await screen.findByText(bg.beforeStart.title);
    await user.click(screen.getByRole('button', { name: bg.declaration.viewFields }));
    expect(screen.getByText(bg.beforeStart.title)).toBeInTheDocument();
    view.unmount();

    renderResults({ ...result, sales: [], appendix8Part1: [], appendix8Part3: [] });
    expect(await screen.findByText(format(bg.results.nothingToDeclare, { year: 2026 }))).toBeInTheDocument();
    expect(screen.queryByText(bg.beforeStart.title)).not.toBeInTheDocument();
  });
});
