import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { AppProviders } from '../../../app/AppProviders';
import { bg } from '../../../i18n/bg';
import { format } from '../../../i18n/format';
import { FormIllustration } from './FormIllustration';

const renderIllustration = (props: Parameters<typeof FormIllustration>[0]) =>
  render(
    <AppProviders>
      <FormIllustration {...props} />
    </AppProviders>,
  );

describe('FormIllustration', () => {
  it('draws Part III of the main form with an X on rows 5 and 8 only', () => {
    renderIllustration({ kind: 'mainPart3', rows: ['5', '8'] });

    expect(screen.getAllByRole('row')).toHaveLength(13);
    const marks = screen.getAllByText('Х');
    expect(marks).toHaveLength(2);
    expect(marks[0]!.closest('tr')).toHaveTextContent(bg.illustrations.mainRows.r5);
    expect(marks[1]!.closest('tr')).toHaveTextContent(bg.illustrations.mainRows.r8);
    expect(screen.getByText(bg.illustrations.caption)).toBeInTheDocument();
  });

  it('marks only row 8 when only Appendix 8 is needed', () => {
    renderIllustration({ kind: 'mainPart3', rows: ['8'] });
    expect(screen.getAllByText('Х')).toHaveLength(1);
  });

  it('puts an X on rows 6 and 9 as well when interest is declared', () => {
    renderIllustration({ kind: 'mainPart3', rows: ['5', '6', '8', '9'] });
    const marks = screen.getAllByText('Х');
    expect(marks.map((mark) => mark.closest('tr')?.textContent)).toEqual([
      expect.stringContaining(bg.illustrations.mainRows.r5),
      expect.stringContaining(bg.illustrations.mainRows.r6),
      expect.stringContaining(bg.illustrations.mainRows.r8),
      expect.stringContaining(bg.illustrations.mainRows.r9),
    ]);
  });

  it('draws row 18 with an empty box labelled "Брой"', () => {
    renderIllustration({ kind: 'mainRow18' });
    const row = screen.getByText(bg.illustrations.row18).closest('tr')!;
    expect(within(row).getByText(bg.illustrations.row18Box)).toBeInTheDocument();
    expect(within(row).queryByText('Х')).not.toBeInTheDocument();
  });

  it('draws Part II of Appendix 5 with row 7 of Table 2 in row 1', () => {
    renderIllustration({ kind: 'app5Part2', row7: '37.96' });
    expect(screen.getAllByRole('row')).toHaveLength(4);
    const row1 = screen.getByText(bg.illustrations.app5Rows.r1).closest('tr')!;
    expect(within(row1).getByText('37,96')).toBeInTheDocument();
    expect(screen.getByText(format(bg.illustrations.app5Row1Note, { amount: '37,96' }))).toBeInTheDocument();
  });
});
