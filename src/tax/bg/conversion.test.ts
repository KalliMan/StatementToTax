import { describe, expect, it } from 'vitest';
import { Dec } from '../../core/decimal';
import { RateTable } from '../../rates/RateTable';
import { toEur } from './conversion';
import { testRateTable } from './testRates';

const rates = testRateTable();

describe('toEur', () => {
  it('divides by the BNB rate from 2026 (USD per 1 euro)', () => {
    const c = toEur({ amount: '100', currency: 'USD' }, '2026-01-05', rates, 'bgn-per-lot');
    expect(c).toBeDefined();
    expect(new Dec(c?.eur ?? '0').equals(new Dec(100).div('1.1664'))).toBe(true);
    expect(c?.bgn).toBeUndefined();
    expect(c?.quote?.rateDate).toBe('2026-01-05');
  });

  it('converts a 2025 amount to leva and then to euro, per policy', () => {
    const money = { amount: '333.33', currency: 'USD' };
    const perLot = toEur(money, '2025-12-01', rates, 'bgn-per-lot');
    expect(perLot?.bgn).toBe('559.79');
    expect(new Dec(perLot?.eur ?? '0').equals(new Dec('559.79').div('1.95583'))).toBe(true);

    const none = toEur(money, '2025-12-01', rates, 'none');
    expect(none?.bgn).toBe('559.794402');
    expect(new Dec(none?.eur ?? '0').equals(new Dec('559.794402').div('1.95583'))).toBe(true);

    const eurPerLot = toEur(money, '2025-12-01', rates, 'eur-per-lot');
    expect(eurPerLot?.bgn).toBe('559.79');
    expect(eurPerLot?.eur).toBe(new Dec('559.79').div('1.95583').toDecimalPlaces(2).toFixed());
  });

  it('leaves EUR unchanged in 2026', () => {
    const c = toEur({ amount: '12.34', currency: 'EUR' }, '2026-03-01', rates, 'bgn-per-lot');
    expect(c?.eur).toBe('12.34');
    expect(c?.quote).toBeUndefined();
  });

  it('round-trips EUR in 2025 through leva', () => {
    const c = toEur({ amount: '100', currency: 'EUR' }, '2025-12-01', rates, 'none');
    expect(c?.bgn).toBe('195.583');
    expect(new Dec(c?.eur ?? '0').equals(100)).toBe(true);
    const rounded = toEur({ amount: '10.01', currency: 'EUR' }, '2025-12-01', rates, 'bgn-per-lot');
    expect(rounded?.bgn).toBe('19.58'); // 10.01 x 1.95583 = 19.5778... leva
    expect(rounded?.eur).toBe(new Dec('19.58').div('1.95583').toFixed());
  });

  it('divides BGN by 1.95583 in 2026', () => {
    const c = toEur({ amount: '195.583', currency: 'BGN' }, '2026-02-01', rates, 'bgn-per-lot');
    expect(new Dec(c?.eur ?? '0').equals(100)).toBe(true);
  });

  it('uses BGN as is before 2026 and converts to euro', () => {
    const c = toEur({ amount: '195.583', currency: 'BGN' }, '2025-06-01', rates, 'bgn-per-lot');
    expect(c?.bgn).toBe('195.58');
  });

  it('applies the unit (100 units)', () => {
    const jpy = new RateTable([
      {
        source: 'BNB',
        currency: 'JPY',
        year: 2025,
        regime: 'BGN',
        unit: 100,
        rates: { '2025-12-01': '1.2345' },
      },
    ]);
    const c = toEur({ amount: '1000', currency: 'JPY' }, '2025-12-01', jpy, 'none');
    expect(c?.bgn).toBe('12.345');
  });

  it('returns undefined when no rate exists', () => {
    expect(toEur({ amount: '1', currency: 'USD' }, '2026-02-02', rates, 'bgn-per-lot')).toBeUndefined();
    expect(toEur({ amount: '1', currency: 'CHF' }, '2026-01-05', rates, 'bgn-per-lot')).toBeUndefined();
  });

  it('marks a conversion that used a look-back', () => {
    const c = toEur({ amount: '100', currency: 'USD' }, '2026-01-10', rates, 'bgn-per-lot');
    expect(c?.quote?.noRateDay).toBe(true);
    expect(c?.quote?.rateDate).toBe('2026-01-09');
  });
});
