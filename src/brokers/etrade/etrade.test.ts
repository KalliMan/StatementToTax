import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { BrokerEvent } from '../../core/events';
import type { Issue } from '../../core/issues';
import type { DetectedFile, ReaderOutput } from '../types';
import { buildXlsx } from '../shared/xlsxBuilder';
import type { BuilderCell, BuilderSheet } from '../shared/xlsxBuilder';
import {
  GL_2025_FILE,
  GL_2026_FILE,
  HISTORY_FILE,
  benefitHistoryBytes,
  benefitHistorySheets,
  esppSheet,
  gl2025Bytes,
  gl2025Sheet,
  gl2026Bytes,
  gl2026Sheet,
  glCollapsedSheet,
  otherSheet,
  restrictedSheet,
  withRows,
} from './fixtures';
import { etrade } from './index';

const n = (value: string): BuilderCell => ({ n: value });

function detected(name: string, bytes: Uint8Array): DetectedFile {
  const kind = etrade.detect({ name, bytes, text: null });
  if (kind === null) throw new Error(`not detected: ${name}`);
  return { name, bytes, text: null, brokerId: 'etrade', kind };
}

const history = (sheets: BuilderSheet[] = benefitHistorySheets) =>
  detected(HISTORY_FILE, benefitHistoryBytes(sheets));
const gl2026 = (sheet = gl2026Sheet) => detected(GL_2026_FILE, gl2026Bytes(sheet));
const gl2025 = (sheet = gl2025Sheet) => detected(GL_2025_FILE, gl2025Bytes(sheet));

const read = (files: DetectedFile[], taxYear = 2026, startDate?: string): ReaderOutput =>
  etrade.read(files, startDate === undefined ? { taxYear } : { taxYear, startDate });
const all = (): ReaderOutput => read([history(), gl2026(), gl2025()]);

const blocking = (out: ReaderOutput): Issue[] => out.issues.filter((i) => i.severity === 'blocking');
const codes = (out: ReaderOutput): string[] => out.issues.map((i) => i.code);
const eventAt = (out: ReaderOutput, id: string): BrokerEvent => {
  const found = out.events.find((e) => e.id === id);
  if (!found) throw new Error(`no event ${id}`);
  return found;
};

const ESPP = `etrade:${HISTORY_FILE}:ESPP`;
const RS = `etrade:${HISTORY_FILE}:Restricted Stock`;
const GL26 = `etrade:${GL_2026_FILE}:G&L_Expanded`;

describe('E*Trade file detection', () => {
  it('recognises the three kinds of workbook by their headers', () => {
    expect(history().kind).toBe('benefit-history');
    expect(gl2026().kind).toBe('gains-losses');
    expect(detected('c.xlsx', buildXlsx([glCollapsedSheet])).kind).toBe('gains-losses-collapsed');
    expect(detected('ospsless.xlsx', buildXlsx([esppSheet])).kind).toBe('benefit-history');
    expect(detected('rs.xlsx', buildXlsx([restrictedSheet])).kind).toBe('benefit-history');
  });

  it('does not recognise text, other zips or workbooks with other headers', () => {
    const none = (bytes: Uint8Array, text: string | null = null) => etrade.detect({ name: 'x', bytes, text });
    expect(none(strToU8('Date,Ticker\n'), 'Date,Ticker\n')).toBeNull();
    expect(none(zipSync({ 'a.txt': strToU8('hi') }))).toBeNull();
    expect(
      none(
        buildXlsx([
          {
            name: 'S',
            rows: [
              ['Name', 'Qty'],
              ['A', n('1')],
            ],
          },
        ]),
      ),
    ).toBeNull();
    expect(none(new Uint8Array())).toBeNull();
  });
});

describe('E*Trade reader on the made-up files', () => {
  const out = all();

  it('has no blocking issue and one warning about shares outside the plans', () => {
    expect(blocking(out)).toEqual([]);
    expect(out.issues).toEqual([
      {
        severity: 'warning',
        code: 'etrade-other-shares',
        source: { broker: 'etrade', file: `${HISTORY_FILE} · Other Stock Plan Shares`, row: 2 },
        params: { symbol: 'ACME', date: '2024-03-01', quantity: '3' },
      },
    ]);
  });

  it('turns the ESPP purchase into an ESPP_PURCHASE at the purchase-day FMV, net of tax collection shares', () => {
    expect(eventAt(out, `${ESPP}:2`)).toEqual({
      id: `${ESPP}:2`,
      source: { broker: 'etrade', file: `${HISTORY_FILE} · ESPP`, row: 2 },
      type: 'ESPP_PURCHASE',
      time: '2025-01-31',
      instrument: { symbol: 'ACME', kind: 'share' },
      quantity: '10',
      fmv: { amount: '100.00', currency: 'USD' },
    });
  });

  it('turns the vest schedule into VEST events: price from the taxable gain, or from a Gains & Losses row', () => {
    const vests = out.events.filter((e) => e.type === 'VEST');
    expect(vests.map((e) => [e.id, e.time, e.quantity, e.fmv])).toEqual([
      [`${RS}:3`, '2024-06-01', '20', { amount: '90.0000', currency: 'USD' }],
      [`${RS}:6`, '2024-12-01', '20', { amount: '95.5', currency: 'USD' }],
    ]);
    expect(vests.every((e) => e.instrument?.symbol === 'ACME')).toBe(true);
  });

  it('emits a sale before the tax year with its quantity only', () => {
    const sale = eventAt(out, `${RS}:9`);
    expect(sale).toEqual({
      id: `${RS}:9`,
      source: { broker: 'etrade', file: `${HISTORY_FILE} · Restricted Stock`, row: 9 },
      type: 'SELL',
      time: '2025-09-15',
      instrument: { symbol: 'ACME', kind: 'share' },
      quantity: '5',
    });
  });

  it('takes the sales of the tax year from Gains & Losses and never from the history', () => {
    const sells = out.events.filter((e) => e.type === 'SELL' && e.time >= '2026-01-01');
    expect(sells.map((e) => [e.id, e.time, e.quantity, e.gross])).toEqual([
      [`${GL26}:2`, '2026-03-02', '4', { amount: '520.00', currency: 'USD' }],
      [`${GL26}:3`, '2026-05-04', '6', { amount: '690.00', currency: 'USD' }],
    ]);
    expect(out.events.some((e) => e.id === `${ESPP}:4` || e.id === `${RS}:10`)).toBe(false);
    // The sale of 2025 in the 2025 file is not an event: the history has it.
    expect(out.events.filter((e) => e.type === 'SELL')).toHaveLength(3);
  });

  it('never uses E*Trade cost basis: no price or fees on any sale', () => {
    expect(JSON.stringify(out.events)).not.toContain('999.99');
    expect(out.events.every((e) => e.price === undefined && e.fees === undefined)).toBe(true);
  });

  it('counts the data rows of each file', () => {
    expect(out.rowCounts).toEqual({
      [HISTORY_FILE]: 4 + 10 + 1,
      [GL_2026_FILE]: 3,
      [GL_2025_FILE]: 1,
    });
  });

  it('has no open question of its own and no instrument details', () => {
    expect(out.openQuestionUses).toEqual([]);
    expect(out.instruments).toEqual([]);
  });
});

describe('E*Trade: files that are missing or wrong', () => {
  it('refuses the collapsed Gains & Losses', () => {
    const collapsed = detected('collapsed.xlsx', buildXlsx([glCollapsedSheet]));
    const out = read([history(), collapsed]);
    expect(out.issues.filter((i) => i.code === 'etrade-gl-collapsed')).toEqual([
      {
        severity: 'blocking',
        code: 'etrade-gl-collapsed',
        source: { broker: 'etrade', file: 'collapsed.xlsx', row: 0 },
        params: { file: 'collapsed.xlsx' },
      },
    ]);
    // It is reported once: no second message about a missing Gains & Losses.
    expect(codes(out)).not.toContain('etrade-gl-missing');
  });

  it('blocks when the history has sales in the tax year but there is no Gains & Losses', () => {
    const out = read([history()]);
    expect(out.issues.filter((i) => i.code === 'etrade-gl-missing')).toMatchObject([
      { severity: 'blocking', params: { file: HISTORY_FILE } },
    ]);
  });

  it('does not need Gains & Losses when the history has no sale in the tax year', () => {
    const noSales2026 = [
      withRows(esppSheet, (rows) => rows.filter((_, i) => i !== 3)),
      withRows(restrictedSheet, (rows) => rows.filter((_, i) => i !== 9)),
    ];
    const out = read([history(noSales2026)]);
    // Only the vest price of the second vest is missing: it comes from a Gains & Losses file.
    expect(codes(out)).toEqual(['etrade-vest-price-missing']);
  });

  it('blocks Gains & Losses without a Benefit History, and returns no events', () => {
    const out = read([gl2026(), gl2025()]);
    expect(blocking(out)).toMatchObject([
      { code: 'etrade-benefit-history-missing', params: { file: GL_2026_FILE } },
    ]);
    expect(out.events).toEqual([]);
  });

  it('blocks two Benefit History files', () => {
    const second = detected('BenefitHistory (1).xlsx', benefitHistoryBytes([esppSheet]));
    const out = read([history(), second, gl2026(), gl2025()]);
    expect(blocking(out)).toMatchObject([
      { code: 'etrade-multiple-benefit-histories', params: { file: 'BenefitHistory (1).xlsx' } },
    ]);
    expect(out.events).toEqual([]);
  });

  it('blocks when the sold quantity differs between the history and Gains & Losses', () => {
    const lessSold = withRows(gl2026Sheet, (rows) => {
      rows[2] = [
        'Sell',
        'ACME',
        'RS',
        n('5'),
        '06/01/2024',
        '05/04/2026',
        n('575.00'),
        null,
        'G-100',
        '06/01/2024',
      ];
      return rows;
    });
    const out = read([history(), gl2026(lessSold), gl2025()]);
    expect(blocking(out)).toMatchObject([
      { code: 'etrade-sales-mismatch', params: { symbol: 'ACME', history: '10', gains: '9' } },
    ]);
  });

  it('does not check sales whose plan type is not RS or ESPP, but still emits them', () => {
    const withOutside = withRows(gl2026Sheet, (rows) => {
      rows.push(['Sell', 'ACME', '', n('2'), '02/02/2020', '06/10/2026', n('250.00')]);
      rows.push(['Sell', 'ACME', 'OSPS', n('1'), '02/02/2020', '06/11/2026', n('125.00')]);
      return rows;
    });
    const out = read([history(), gl2026(withOutside), gl2025()]);
    expect(blocking(out)).toEqual([]);
    expect(
      out.events.filter((e) => e.type === 'SELL' && e.time >= '2026-01-01').map((e) => e.quantity),
    ).toEqual(['4', '6', '2', '1']);
  });

  it('counts identical Gains & Losses rows in several files once', () => {
    const copy = detected('G&L_Expanded_copy.xlsx', gl2026Bytes(withRows(gl2026Sheet, (rows) => rows)));
    const second = { ...copy, bytes: new Uint8Array(copy.bytes) };
    const out = read([history(), gl2026(), second, gl2025()]);
    expect(blocking(out)).toEqual([]);
    expect(out.events.filter((e) => e.type === 'SELL' && e.time >= '2026-01-01')).toHaveLength(2);
  });

  it('does not make events from another year of Gains & Losses, and checks only the tax year', () => {
    // 2025 file only: the history has 2026 sales, so the quantities differ.
    const out = read([history(), gl2025()]);
    expect(blocking(out).map((i) => i.code)).toEqual(['etrade-sales-mismatch']);
    expect(out.events.filter((e) => e.source.file.startsWith(GL_2025_FILE))).toEqual([]);
  });
});

describe('E*Trade: sales after the tax year', () => {
  it('passes them on without checking them, so that the engine reports them as skipped', () => {
    const later = withRows(esppSheet, (rows) => {
      rows.splice(4, 0, ['Event', null, null, null, null, null, null, null, 'SELL', '03/02/2027', n('1')]);
      return rows;
    });
    const out = read([history([later, restrictedSheet]), gl2026(), gl2025()]);
    expect(blocking(out)).toEqual([]);
    expect(eventAt(out, `${ESPP}:5`)).toMatchObject({ type: 'SELL', time: '2027-03-02', quantity: '1' });
    expect(eventAt(out, `${ESPP}:5`).gross).toBeUndefined();
  });
});

describe('E*Trade: start of the history', () => {
  const START = '2025-01-01';

  it('says that it supports a start date', () => {
    expect(etrade.supportsStartDate).toBe(true);
  });

  it('skips the rows before it without any other check, and warns once with their number', () => {
    // Without the 2025 Gains & Losses file the 2024 vests would have no price: skipped rows never ask for one.
    const out = read([history(), gl2026()], 2026, START);
    expect(blocking(out)).toEqual([]);
    expect(out.events.filter((e) => e.type === 'VEST')).toEqual([]);
    expect(out.events.filter((e) => e.type === 'ESPP_PURCHASE').map((e) => e.time)).toEqual(['2025-01-31']);
    expect(out.events.filter((e) => e.type === 'SELL').map((e) => e.time)).toEqual([
      '2025-09-15',
      '2026-03-02',
      '2026-05-04',
    ]);
    expect(out.issues.filter((i) => i.code === 'etrade-other-shares')).toEqual([]);
    expect(out.issues.filter((i) => i.code === 'history-start-applied')).toEqual([
      {
        severity: 'warning',
        code: 'history-start-applied',
        source: { broker: 'etrade', file: '', row: 0 },
        params: { broker: 'E*Trade', date: START, count: '3' }, // two vests and the other-shares row
      },
    ]);
  });

  it('skips sales before it too, but keeps the ones after it', () => {
    const out = read([history(), gl2026(), gl2025()], 2026, '2025-10-01');
    // The ESPP purchase of January 2025, the 2025 sale (September), and the two vests of 2024 are before it.
    expect(blocking(out)).toEqual([]);
    expect(out.events.filter((e) => e.type !== 'SELL')).toEqual([]);
    expect(out.events.filter((e) => e.type === 'SELL').map((e) => e.time)).toEqual([
      '2026-03-02',
      '2026-05-04',
    ]);
    expect(out.issues.find((i) => i.code === 'history-start-applied')?.params['count']).toBe('5');
  });

  it('still reports a date that cannot be read', () => {
    const bad = withRows(restrictedSheet, (rows) => {
      rows[2] = rows[2]!.map((cell, i) => (i === 6 ? 'soon' : cell));
      return rows;
    });
    const out = read([history([esppSheet, bad]), gl2026(), gl2025()], 2026, START);
    expect(blocking(out)).toMatchObject([
      { code: 'invalid-value', params: { column: 'Vest Date', value: 'soon' } },
    ]);
  });

  it('gives no warning when no row is before the start date, and changes nothing without one', () => {
    const none = read([history(), gl2026(), gl2025()], 2026, '2020-01-01');
    expect(codes(none)).toEqual(['etrade-other-shares']);
    expect(none.events).toEqual(all().events);
  });

  it('keeps the sales after the start that belong to a purchase before it', () => {
    const out = read([history(), gl2026(), gl2025()], 2026, '2026-01-01');
    // The history sales of 2026 still match Gains & Losses, although their purchases are skipped.
    expect(blocking(out)).toEqual([]);
    expect(out.events.filter((e) => e.type === 'SELL').map((e) => e.id)).toEqual([`${GL26}:2`, `${GL26}:3`]);
  });
});

describe('E*Trade: the price on the vest day', () => {
  const noPrice = (): BuilderSheet[] => [
    esppSheet,
    withRows(restrictedSheet, (rows) => {
      rows[4] = rows[4]!.map((cell, i) => (i === 11 ? n('0') : cell)); // the Bulgaria gain is gone
      return rows;
    }),
  ];

  it('uses the Vest Date FMV of a Gains & Losses row exactly, before the taxable gain', () => {
    const withFmv = withRows(gl2026Sheet, (rows) => {
      rows[2] = [...rows[2]!];
      rows[2]![10] = '$91.2500';
      return rows;
    });
    const out = read([history(), gl2026(withFmv), gl2025()]);
    expect(eventAt(out, `${RS}:3`).fmv).toEqual({ amount: '91.2500', currency: 'USD' });
  });

  it('blocks when there is no source of the price, naming the grant and the vest date', () => {
    const out = read([
      history(noPrice()),
      gl2026(),
      gl2025(withRows(gl2025Sheet, (rows) => rows.slice(0, 1))),
    ]);
    expect(out.issues.filter((i) => i.code === 'etrade-vest-price-missing' && i.source?.row === 3)).toEqual([
      {
        severity: 'blocking',
        code: 'etrade-vest-price-missing',
        source: { broker: 'etrade', file: `${HISTORY_FILE} · Restricted Stock`, row: 3 },
        params: { grant: 'G-100', date: '2024-06-01' },
      },
    ]);
    expect(out.events.some((e) => e.id === `${RS}:6`)).toBe(false);
  });

  it('blocks when two Gains & Losses rows give different prices for the same vest', () => {
    const conflicting = withRows(gl2025Sheet, (rows) => {
      rows.push([
        'Sell',
        'ACME',
        'RS',
        n('1'),
        '12/01/2024',
        '09/16/2025',
        n('96.00'),
        null,
        'G-100',
        '12/01/2024',
        n('96'),
      ]);
      return rows;
    });
    const out = read([history(), gl2026(), gl2025(conflicting)]);
    expect(blocking(out)).toMatchObject([
      { code: 'invalid-value', params: { column: 'Vest Date FMV', value: '95.5 / 96' } },
    ]);
  });

  it('blocks when the taxable gain rows of one vest disagree', () => {
    const disagree = withRows(restrictedSheet, (rows) => {
      rows.splice(
        5,
        0,
        [...rows[4]!].map((cell, i) => (i === 11 ? n('1801.00') : cell)),
      );
      return rows;
    });
    const out = read([history([esppSheet, disagree]), gl2026(), gl2025()]);
    expect(blocking(out)).toMatchObject([
      { code: 'invalid-value', params: { column: 'Taxable Gain', value: '1800 / 1801' } },
    ]);
  });

  it('divides the taxable gain by the vested quantity and rounds half up to 4 decimals', () => {
    const odd = withRows(restrictedSheet, (rows) => {
      rows[4] = rows[4]!.map((cell, i) => (i === 11 ? n('1000.01') : i === 8 ? n('3') : cell));
      rows[2] = rows[2]!.map((cell, i) => (i === 8 || i === 9 ? n('3') : cell));
      return rows;
    });
    const out = read([history([esppSheet, odd]), gl2026(), gl2025()]);
    expect(blocking(out)).toEqual([]);
    // 1000.01 / 3 = 333.33666...
    expect(eventAt(out, `${RS}:3`).fmv).toEqual({ amount: '333.3367', currency: 'USD' });
    expect(eventAt(out, `${RS}:3`).quantity).toBe('3');
  });

  it('does not ask for a price for a vest after the tax year', () => {
    const later = withRows(restrictedSheet, (rows) => {
      rows.splice(10, 0, [
        'Vest Schedule',
        null,
        'G-100',
        null,
        null,
        n('3'),
        '01/15/2027',
        n('20'),
        n('20'),
        n('20'),
      ]);
      return rows;
    });
    const out = read([history([esppSheet, later]), gl2026(), gl2025()]);
    expect(blocking(out)).toEqual([]);
    const future = eventAt(out, `${RS}:11`);
    expect(future).toMatchObject({ type: 'VEST', time: '2027-01-15', quantity: '20' });
    expect(future.fmv).toBeUndefined();
  });

  it('gives no event for a vest with nothing released', () => {
    const cancelled = withRows(restrictedSheet, (rows) => {
      rows[5] = rows[5]!.map((cell, i) => (i === 9 ? n('0') : cell));
      return rows;
    });
    const out = read([history([esppSheet, cancelled]), gl2026(), gl2025()]);
    expect(out.events.filter((e) => e.type === 'VEST')).toHaveLength(1);
  });
});

describe('E*Trade: rows that are not understood', () => {
  const badHistory = (sheets: BuilderSheet[]) => read([history(sheets), gl2026(), gl2025()]);

  it('stops on an unknown record type in each sheet, and on an unknown event type', () => {
    const espp = withRows(esppSheet, (rows) => {
      rows.push(['Mystery', 'ACME']);
      rows.push(['Event', null, null, null, null, null, null, null, 'DEPOSIT', '03/03/2026', n('1')]);
      return rows;
    });
    const restricted = withRows(restrictedSheet, (rows) => {
      rows.push(['Surprise']);
      rows.push([
        'Event',
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        'Shares gifted',
        '03/03/2026',
        n('1'),
      ]);
      return rows;
    });
    const other = withRows(otherSheet, (rows) => {
      rows.push(['Sale', 'ACME', '02-MAR-2024', n('1')]);
      return rows;
    });
    const out = badHistory([espp, restricted, other]);
    expect(
      blocking(out).map((i) => [i.code, i.source?.file.split(' · ')[1], i.source?.row, i.params['type']]),
    ).toEqual([
      ['unknown-row-type', 'ESPP', 6, 'Mystery'],
      ['unknown-row-type', 'ESPP', 7, 'DEPOSIT'],
      ['unknown-row-type', 'Restricted Stock', 12, 'Surprise'],
      ['unknown-row-type', 'Restricted Stock', 13, 'Shares gifted'],
      ['unknown-row-type', 'Other Stock Plan Shares', 3, 'Sale'],
    ]);
  });

  it('stops on an unknown record type in Gains & Losses', () => {
    const odd = withRows(gl2026Sheet, (rows) => {
      rows.push(['Adjustment', 'ACME']);
      return rows;
    });
    const out = read([history(), gl2026(odd), gl2025()]);
    expect(blocking(out)).toMatchObject([
      { code: 'unknown-row-type', params: { type: 'Adjustment' }, source: { row: 5 } },
    ]);
  });

  it('stops on a date that is a number (an Excel date serial) or in another form, naming the column', () => {
    const serial = withRows(esppSheet, (rows) => {
      rows[1] = rows[1]!.map((cell, i) => (i === 2 ? n('45688') : cell));
      return rows;
    });
    expect(blocking(badHistory([serial, restrictedSheet]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Purchase Date', value: '45688' }, source: { row: 2 } },
    ]);

    const wrongForm = withRows(restrictedSheet, (rows) => {
      rows[2] = rows[2]!.map((cell, i) => (i === 6 ? '2024-06-01' : cell));
      return rows;
    });
    expect(blocking(badHistory([esppSheet, wrongForm]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Vest Date', value: '2024-06-01' } },
    ]);

    const dayFirst = withRows(gl2026Sheet, (rows) => {
      rows[1] = rows[1]!.map((cell, i) => (i === 5 ? '25/12/2026' : cell));
      return rows;
    });
    expect(blocking(read([history(), gl2026(dayFirst), gl2025()]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Date Sold', value: '25/12/2026' } },
    ]);
  });

  it('stops when Net Shares is not the purchased quantity minus the tax collection shares', () => {
    const wrong = withRows(esppSheet, (rows) => {
      rows[1] = rows[1]!.map((cell, i) => (i === 7 ? n('9') : cell));
      return rows;
    });
    expect(blocking(badHistory([wrong, restrictedSheet]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Net Shares', value: '9' } },
    ]);
  });

  it('subtracts tax collection shares from the purchased quantity', () => {
    const taxed = withRows(esppSheet, (rows) => {
      rows[1] = rows[1]!.map((cell, i) => (i === 6 ? n('3') : i === 7 ? n('7') : cell));
      return rows;
    });
    const out = badHistory([taxed, restrictedSheet]);
    expect(eventAt(out, `${ESPP}:2`).quantity).toBe('7');
  });

  it('stops when more shares were released than vested', () => {
    const wrong = withRows(restrictedSheet, (rows) => {
      rows[2] = rows[2]!.map((cell, i) => (i === 9 ? n('21') : cell));
      return rows;
    });
    expect(blocking(badHistory([esppSheet, wrong]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Released Qty', value: '21' } },
    ]);
  });

  it('stops on a quantity or an amount that does not parse, naming the column', () => {
    const badQty = withRows(restrictedSheet, (rows) => {
      rows[8] = rows[8]!.map((cell, i) => (i === 14 ? 'five' : cell));
      return rows;
    });
    expect(blocking(badHistory([esppSheet, badQty]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Qty. or Amount', value: 'five' } },
    ]);
    const badProceeds = withRows(gl2026Sheet, (rows) => {
      rows[1] = rows[1]!.map((cell, i) => (i === 6 ? 'EUR 5.00' : cell));
      return rows;
    });
    expect(blocking(read([history(), gl2026(badProceeds), gl2025()]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Total Proceeds', value: 'EUR 5.00' } },
    ]);
  });

  it('stops on a sale of a grant that has no Grant row', () => {
    const orphan = withRows(restrictedSheet, (rows) => {
      rows[2] = rows[2]!.map((cell, i) => (i === 2 ? 'G-999' : cell));
      return rows;
    });
    expect(blocking(badHistory([esppSheet, orphan]))).toMatchObject([
      { code: 'invalid-value', params: { column: 'Grant Number', value: 'G-999' } },
    ]);
  });

  it('stops on a header that lacks a column, listing the missing names', () => {
    const noQty = withRows(esppSheet, (rows) => {
      rows[0] = rows[0]!.map((cell) => (cell === 'Net Shares' ? 'Net' : cell));
      return rows;
    });
    const out = badHistory([noQty, restrictedSheet]);
    expect(blocking(out)).toMatchObject([
      {
        code: 'header-mismatch',
        params: { file: `${HISTORY_FILE} · ESPP`, missing: 'Net Shares' },
        source: { row: 1 },
      },
    ]);
    const noSecondVested = withRows(restrictedSheet, (rows) => {
      rows[0] = rows[0]!.filter((_, i) => i !== 8);
      return rows;
    });
    expect(blocking(badHistory([esppSheet, noSecondVested]))[0]).toMatchObject({
      code: 'header-mismatch',
      params: { missing: 'Vested Qty. (2)' },
    });
  });

  it('allows extra columns', () => {
    const wider = withRows(gl2026Sheet, (rows) =>
      rows.map((row, i) => {
        const padded = [...row, ...Array<BuilderCell>(11 - row.length).fill(null)];
        return [...padded, i === 0 ? 'Note' : 'x'];
      }),
    );
    expect(blocking(read([history(), gl2026(wider), gl2025()]))).toEqual([]);
  });

  it('reads the Qty. header of Gains & Losses when there is no Quantity column', () => {
    const renamed = withRows(gl2026Sheet, (rows) => {
      rows[0] = rows[0]!.map((cell) => (cell === 'Quantity' ? 'Qty.' : cell));
      return rows;
    });
    expect(blocking(read([history(), gl2026(renamed), gl2025()]))).toEqual([]);
  });

  it('warns about a sheet it does not recognise and about an unreadable shares sheet header', () => {
    const extra: BuilderSheet = {
      name: 'Notes',
      rows: [
        ['Something', 'else'],
        ['a', 'b'],
      ],
    };
    const out = read([history([...benefitHistorySheets, extra]), gl2026(), gl2025()]);
    expect(blocking(out)).toEqual([]);
    expect(out.issues.filter((i) => i.code === 'etrade-sheet-ignored')).toEqual([
      {
        severity: 'warning',
        code: 'etrade-sheet-ignored',
        source: { broker: 'etrade', file: HISTORY_FILE, row: 0 },
        params: { sheet: 'Notes' },
      },
    ]);
  });
});

describe('E*Trade: a Benefit History that does not go back far enough', () => {
  const partial = (out: ReaderOutput): Issue[] =>
    out.issues.filter((i) => i.code === 'etrade-history-may-be-partial');
  // A 2025 sale of shares acquired in 2023, before the first event of the made-up Benefit History (June 2024).
  const olderSale = withRows(gl2025Sheet, (rows) => [
    ...rows,
    [
      'Sell',
      'ACME',
      'RS',
      n('2'),
      '03/15/2023',
      '09/20/2025',
      n('200.00'),
      n('999.99'),
      'G-050',
      '03/15/2023',
      n('90'),
    ],
  ]);

  it('gives no warning when every acquisition is covered by the history', () => {
    expect(partial(all())).toEqual([]);
  });

  it('warns once, with the oldest acquisition date, when a sale was acquired before the history starts', () => {
    const out = read([history(), gl2026(), gl2025(olderSale)]);
    expect(partial(out)).toEqual([
      {
        severity: 'warning',
        code: 'etrade-history-may-be-partial',
        source: { broker: 'etrade', file: `${GL_2025_FILE} · G&L_Expanded`, row: 3 },
        params: { date: '2023-03-15' },
      },
    ]);
    expect(blocking(out)).toEqual([]);
  });

  it('gives no warning when a history start date is set', () => {
    expect(partial(read([history(), gl2026(), gl2025(olderSale)], 2026, '2025-01-01'))).toEqual([]);
  });
});
