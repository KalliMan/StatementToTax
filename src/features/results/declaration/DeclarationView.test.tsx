import { useEffect } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppProviders } from '../../../app/AppProviders';
import { useWizardContext } from '../../../contexts/wizard/useWizardContext';
import { bg } from '../../../i18n/bg';
import { format } from '../../../i18n/format';
import { fixtureResult, fixtureResultWithInterest } from '../fixtureResult';
import type { OkCalcResult } from '../../../lib/resultSections';
import { ResultsStep } from '../ResultsStep';

let result: OkCalcResult;

beforeAll(async () => {
  result = await fixtureResult();
});

/** Puts a finished calculation into the wizard state, then shows the results step. */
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

const copyName = (labelKey: keyof typeof bg.results.fields) =>
  format(bg.declaration.copyCell, { label: bg.results.fields[labelKey] });

describe('DeclarationView', () => {
  it('is the default view and numbers the columns of Part III from 1 to 12', async () => {
    renderResults();

    expect(await screen.findByRole('button', { name: bg.declaration.viewForm })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const table = screen.getByRole('table', { name: new RegExp(bg.declaration.app8.part3.slice(0, 20)) });
    const numberRow = within(table)
      .getAllByRole('row')
      .find((row) => row.classList.contains('decl-numbers'));
    expect(numberRow).toBeDefined();
    expect(
      within(numberRow!)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(within(table).getByText(bg.declaration.app8.part3Cols.c10)).toBeInTheDocument();
    expect(screen.getByText(bg.declaration.app8.proofNote)).toBeInTheDocument();
  });

  it('shows both appendices, the note for the main form and Part III in a scrollable region', async () => {
    renderResults();

    expect(
      await screen.findByText(format(bg.beforeStart.items.markAppendices, { list: '№ 5 и № 8' })),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: bg.declaration.app5.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: bg.declaration.app8.title })).toBeInTheDocument();
    const scrollers = document.querySelectorAll('.decl-table-scroll');
    expect(scrollers).toHaveLength(3);
    for (const scroller of scrollers) expect(scroller.querySelector('table')).not.toBeNull();
  });

  it('names the ticker of each Part I row', async () => {
    renderResults();
    await screen.findByRole('button', { name: bg.declaration.viewForm });

    const part1 = screen.getByText(bg.declaration.app8.part1Cols.c1).closest('table')!;
    const tickers = [...part1.querySelectorAll('.decl-row-note')].map((node) => node.textContent);
    expect(tickers).toEqual(result.appendix8Part1.map((holding) => holding.instrument.symbol));
  });

  it('shows the computed rows without a copy button', async () => {
    renderResults();
    await screen.findByRole('button', { name: bg.declaration.viewForm });

    const row5 = screen.getByText(bg.declaration.app5.row5).closest('tr')!;
    expect(within(row5).getByText('42,18')).toHaveAttribute('title', bg.declaration.portalComputes);
    expect(within(row5).queryByRole('button')).not.toBeInTheDocument();
    const row6 = screen.getByText(bg.declaration.app5.row6).closest('tr')!;
    expect(within(row6).getByText('4,22')).toBeInTheDocument();
  });

  it('selects a field when its cell is clicked and explains it in the panel', async () => {
    const user = userEvent.setup();
    renderResults();
    await screen.findByRole('button', { name: bg.declaration.viewForm });

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    const part3 = screen.getByText(bg.declaration.app8.part3Cols.c10).closest('table')!;
    // columns 10 and 11 both read 0,02 here; the first one is the credit limit
    const [cell] = within(part3).getAllByRole('button', { name: '0,02' });
    await user.click(cell!);

    const panel = screen.getByRole('complementary');
    expect(within(panel).getByText(bg.results.fields.bgTax)).toBeInTheDocument();
    expect(cell!).toHaveAttribute('aria-pressed', 'true');

    // the dock has a close button that clears the selection
    await user.click(screen.getByRole('button', { name: bg.declaration.closeExplain }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(cell!).toHaveAttribute('aria-pressed', 'false');
  });

  it('marks a field as entered with its copy button and the field view shows it entered', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderResults();
    await screen.findByRole('button', { name: bg.declaration.viewForm });

    await user.click(screen.getByRole('button', { name: copyName('profit') }));
    expect(writeText).toHaveBeenCalledWith('42.18');
    const copyButton = screen.getByRole('button', { name: copyName('profit') });
    expect(copyButton).toHaveAttribute('aria-pressed', 'true');
    expect(copyButton).toHaveTextContent('✓');

    await user.click(screen.getByRole('button', { name: bg.declaration.viewFields }));
    expect(screen.getAllByRole('button', { name: bg.results.entered })).toHaveLength(1);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: bg.declaration.viewForm }));
    expect(screen.getByRole('button', { name: copyName('profit') })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says so when the clipboard refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderResults();
    await screen.findByRole('button', { name: bg.declaration.viewForm });

    await user.click(screen.getByRole('button', { name: copyName('salePrice') }));

    expect(await screen.findByText(bg.results.copyFailed)).toBeInTheDocument();
  });

  it('leaves out Appendix 5, and the field view then starts at the first shown field', async () => {
    renderResults({ ...result, sales: [] });

    expect(
      await screen.findByRole('heading', { level: 2, name: bg.declaration.app8.title }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: bg.declaration.app5.title })).not.toBeInTheDocument();
    expect(
      screen.getByText(format(bg.beforeStart.items.markAppendices, { list: '№ 8' })),
    ).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: bg.declaration.viewFields }));
    const panel = screen.getByRole('complementary');
    expect(within(panel).getByText(bg.results.fields.kind)).toBeInTheDocument();
  });

  it('says there is nothing to declare when no page is needed', async () => {
    renderResults({ ...result, sales: [], appendix8Part1: [], appendix8Part3: [] });

    expect(await screen.findByText(format(bg.results.nothingToDeclare, { year: 2026 }))).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: bg.declaration.viewForm })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: bg.nav.downloadCsv })).toBeInTheDocument();
  });
});

describe('DeclarationView, interest', () => {
  it('shows Appendix 6 with code 603 and Appendix 9 Part II with its ten columns', async () => {
    const withInterest = await fixtureResultWithInterest();
    renderResults(withInterest);

    expect(await screen.findByRole('heading', { name: bg.declaration.app6.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: bg.declaration.app9.title })).toBeInTheDocument();
    const app6 = screen.getByRole('table', { name: /лихви, код 603/ });
    expect(within(app6).getByText('603')).toBeInTheDocument();
    expect(within(app6).getByRole('button', { name: copyName('interestGross') })).toBeInTheDocument();

    const app9 = screen.getByRole('table', { name: new RegExp(bg.declaration.app9.part2.slice(0, 20)) });
    const numberRow = within(app9)
      .getAllByRole('row')
      .find((row) => row.classList.contains('decl-numbers'));
    expect(
      within(numberRow!)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(within(app9).getByText(bg.declaration.app9.part2Total)).toBeInTheDocument();
    expect(screen.getByText(bg.declaration.app9.proofNote)).toBeInTheDocument();
  });
});
