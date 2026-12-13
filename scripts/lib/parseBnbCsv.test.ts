import { describe, expect, it } from 'vitest';
import { parseBnbCsv } from './parseBnbCsv.ts';

const BOM = '\uFEFF';
const title25 =
  'Курсове на българския лев към отделни чуждестранни валути и цена на златото, валидни за периода от 01.12.2025 до 31.12.2025';
const header25 = 'Период, Код, за,в BGN, за 1 BGN';
const title26 = 'Валутни курсове на чуждестранни валути за 2026';
const header26 = 'Дата,Наименование,Код,Чуждестранна валута за едно евро,Евро за единица чуждестранна валута';

describe('parseBnbCsv', () => {
  it('parses the leva format (years up to 2025)', () => {
    const text = `${BOM}${title25}\r\n${header25}\r\n01.12.2025, USD, 1,1.6794, 0.595451, \r\n02.12.2025, USD, 1,1.68403, 0.593813, \r\n`;
    const series = parseBnbCsv(text, 'USD', 2025);
    expect(series).toEqual({
      source: 'BNB',
      currency: 'USD',
      year: 2025,
      regime: 'BGN',
      unit: 1,
      rates: { '2025-12-01': '1.6794', '2025-12-02': '1.68403' },
    });
  });

  it('parses the euro format (2026)', () => {
    const text = `${BOM}${title26}\n${header26}\n05.01.2026, USD, 1.1664, 0.8573, \n06.01.2026, USD, 1.1707, 0.8542, \n`;
    const series = parseBnbCsv(text, 'USD', 2026);
    expect(series.regime).toBe('EUR');
    expect(series.unit).toBe(1);
    expect(series.rates).toEqual({ '2026-01-05': '1.1664', '2026-01-06': '1.1707' });
  });

  it('reads a unit of 100 and sorts the dates', () => {
    const text = `${BOM}${title25}\n${header25}\n02.12.2025, JPY, 100,1.0800, 0.1\n01.12.2025, JPY, 100,1.0745, 0.1\n\n`;
    const series = parseBnbCsv(text, 'JPY', 2025);
    expect(series.unit).toBe(100);
    expect(Object.keys(series.rates)).toEqual(['2025-12-01', '2025-12-02']);
  });

  it('throws on a wrong currency code', () => {
    const text = `${title25}\n${header25}\n01.12.2025, GBP, 1,2.1, 0.5, \n`;
    expect(() => parseBnbCsv(text, 'USD', 2025)).toThrow();
  });

  it('throws when there are no data lines', () => {
    expect(() => parseBnbCsv(`${BOM}${title25}\n${header25}\n`, 'USD', 2025)).toThrow('No data lines');
  });

  it('throws on a duplicate date', () => {
    const text = `${title25}\n${header25}\n01.12.2025, USD, 1,1.6794, 0.5, \n01.12.2025, USD, 1,1.6794, 0.5, \n`;
    expect(() => parseBnbCsv(text, 'USD', 2025)).toThrow('Duplicate');
  });

  it('throws on a date outside the year and on a non-decimal rate', () => {
    expect(() =>
      parseBnbCsv(`${title25}\n${header25}\n01.12.2024, USD, 1,1.6794, 0.5, \n`, 'USD', 2025),
    ).toThrow();
    expect(() =>
      parseBnbCsv(`${title25}\n${header25}\n01.12.2025, USD, 1,abc, 0.5, \n`, 'USD', 2025),
    ).toThrow();
  });
});
