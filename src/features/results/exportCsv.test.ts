import { beforeAll, describe, expect, it } from 'vitest';
import { bg } from '../../i18n/bg';
import { en } from '../../i18n/en';
import { csvDownload, resultsToCsv } from './exportCsv';
import { fixtureResult, fixtureResultWithInterest } from './fixtureResult';
import { buildSections, type ResultSection } from '../../lib/resultSections';

let sections: ResultSection[];

beforeAll(async () => {
  sections = buildSections(await fixtureResult());
});

describe('resultsToCsv', () => {
  it('starts with the header and uses CRLF', () => {
    const csv = resultsToCsv(sections, bg);
    expect(csv.startsWith('Раздел;Ред;Поле;Стойност\r\n')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('writes a known line with a comma as the decimal separator', () => {
    const lines = resultsToCsv(sections, bg).split('\r\n');
    expect(lines).toContain(
      'Приложение 5 · Таблица 2;Код 508;Общ размер на продажните цени при продажба или замяна на финансови активи;213,91',
    );
  });

  it('writes the currency after an amount that is not in euro, dates as day.month.year and the text of a value', () => {
    const lines = resultsToCsv(sections, bg).split('\r\n');
    expect(lines).toContain(
      'Приложение 8 · Част I;Ред 1 · AAPL · Apple Inc;Обща цена на придобиване в съответната валута;200,00 USD',
    );
    expect(lines).toContain(
      'Приложение 8 · Част I;Ред 1 · AAPL · Apple Inc;Дата и година на придобиване;01.12.2025',
    );
    expect(lines).toContain('Приложение 8 · Част I;Ред 1 · AAPL · Apple Inc;Вид;Акции');
  });

  it('follows the interface language', () => {
    const csv = resultsToCsv(sections, en);
    expect(csv.split('\r\n')[0]).toBe('Section;Row;Field;Value');
    expect(csv).toContain(
      'Appendix 5 · Table 2;Code 508;Total sale prices on the sale or exchange of financial assets;213,91',
    );
  });

  it('quotes a cell that contains the separator and does not let text start like a formula', () => {
    const odd: ResultSection[] = [
      {
        id: 'app8p3',
        blocks: [
          {
            id: 'x',
            titleParams: { n: '1', name: 'A; "B"' },
            fields: [{ id: 'x.payer', labelKey: 'payer', value: '=SUM(A1)', kind: 'text' }],
          },
        ],
      },
    ];
    const lines = resultsToCsv(odd, bg).split('\r\n');
    expect(lines[1]).toBe(
      'Приложение 8 · Част III;"Ред 1 · A; ""B""";Наименование на лицето, изплатило дохода;\'=SUM(A1)',
    );
  });
});

describe('csvDownload', () => {
  it('names the file by tax year and starts it with a byte order mark', () => {
    const file = csvDownload(sections, bg, 2026);
    expect(file.filename).toBe('statementtotax-2026.csv');
    expect(file.text.charCodeAt(0)).toBe(0xfeff);
    expect(file.mime).toBe('text/csv;charset=utf-8');
  });
});

describe('resultsToCsv, interest', () => {
  it('writes the Appendix 6 amount and the Appendix 9 credit rows', async () => {
    const result = await fixtureResultWithInterest();
    const lines = resultsToCsv(buildSections(result), bg).split('\r\n');
    expect(lines).toContain(
      `Приложение 6 · Част I;Код 603;Лихви, брутна сума (без разходи);${result.appendix6.gross.value.replace('.', ',')}`,
    );
    expect(lines).toContain(
      'Приложение 9 · Част II;Ред 1 · Broker X;Размер на признатия данъчен кредит;0,86',
    );
    expect(lines).toContain('Приложение 9 · Част II;Ред 1 · Broker X;Държава;IE');
    expect(resultsToCsv(buildSections(result), en)).toContain(
      'Appendix 9 · Part II;Row 1 · Broker X;Tax paid abroad;1,71',
    );
  });
});

describe('csvDownload before the tax year is over', () => {
  it('says in the name that the file is preliminary', () => {
    expect(csvDownload([], bg, 2026, true).filename).toBe('statementtotax-2026-preliminary.csv');
  });
});
