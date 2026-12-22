import { describe, expect, it } from 'vitest';
import { bg } from '../../i18n/bg';
import { impactLines, optionLabel } from './openQuestionImpact';
import type { OkCalcResult } from '../../lib/resultSections';

const zero = { salePrice: '0.00', acquisitionCost: '0.00', profit: '0.00', loss: '0.00' };

describe('impactLines', () => {
  it('lists only the fields that another policy would change, with their sign', () => {
    const result = {
      levaRoundingImpact: [
        { policy: 'eur-per-lot', ...zero, acquisitionCost: '0.01', profit: '-0.01' },
        { policy: 'none', ...zero },
      ],
    } as unknown as OkCalcResult;
    expect(impactLines(result)).toEqual([
      { policy: 'eur-per-lot', fieldKey: 'acquisitionCost', amount: '0.01' },
      { policy: 'eur-per-lot', fieldKey: 'profit', amount: '-0.01' },
    ]);
  });
});

describe('optionLabel', () => {
  it('names every option of the registry and falls back to the id', () => {
    expect(optionLabel('bgn-per-lot', bg)).toBe('закръгляне в левове за всяка покупка');
    expect(optionLabel('something-new', bg)).toBe('something-new');
  });
});
