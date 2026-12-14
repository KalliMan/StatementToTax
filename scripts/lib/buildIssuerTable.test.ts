import { describe, expect, it } from 'vitest';
import { buildIssuerTable, cikKey } from './buildIssuerTable.ts';

describe('buildIssuerTable', () => {
  it('maps tickers to the ISO country of their CIK, sorted by ticker', () => {
    const table = buildIssuerTable(
      [
        { ticker: 'ZETA', cik: 3 },
        { ticker: 'acme', cik: 1 },
        { ticker: 'BETA', cik: '0000000002' },
      ],
      new Map([
        ['1', 'DE'],
        ['2', 'X0'],
        ['3', 'K3'],
      ]),
    );
    expect(table).toEqual({ ACME: 'US', BETA: 'GB', ZETA: 'HK' });
    expect(Object.keys(table)).toEqual(['ACME', 'BETA', 'ZETA']);
  });

  it('leaves out tickers with no CIK entry, an empty code or an unknown code', () => {
    const table = buildIssuerTable(
      [
        { ticker: 'AAAA', cik: 1 },
        { ticker: 'BBBB', cik: 2 },
        { ticker: 'CCCC', cik: 3 },
        { ticker: 'DDDD', cik: 4 },
      ],
      new Map([
        ['1', ''],
        ['2', 'XX'],
        ['3', 'ZZ'],
      ]),
    );
    expect(table).toEqual({});
  });

  it('keeps the first listing of a repeated ticker and skips blank tickers', () => {
    const table = buildIssuerTable(
      [
        { ticker: 'ACME', cik: 1 },
        { ticker: 'acme', cik: 2 },
        { ticker: ' ', cik: 1 },
      ],
      new Map([
        ['1', 'DE'],
        ['2', 'X0'],
      ]),
    );
    expect(table).toEqual({ ACME: 'US' });
  });

  it('stores a share-class ticker as given', () => {
    expect(buildIssuerTable([{ ticker: 'ACME-B', cik: 1 }], new Map([['1', 'NY']]))).toEqual({
      'ACME-B': 'US',
    });
  });
});

describe('cikKey', () => {
  it('drops leading zeros', () => {
    expect(cikKey('0000320193')).toBe('320193');
    expect(cikKey(320193)).toBe('320193');
    expect(cikKey('0')).toBe('0');
  });
});
