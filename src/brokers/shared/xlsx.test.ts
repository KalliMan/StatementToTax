import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readXlsx } from './xlsx';
import { buildXlsx } from './xlsxBuilder';

describe('readXlsx', () => {
  it('reads shared strings, inline strings, numbers and booleans, with gaps as empty cells', () => {
    const bytes = buildXlsx([
      {
        name: 'First',
        rows: [
          ['Name', 'Qty', { inline: 'inline text' }, { b: true }],
          [],
          ['Alpha', null, { n: '5' }, { b: false }],
          [null, null, null, 'Far'],
        ],
      },
      { name: 'Second', rows: [['x']] },
    ]);
    const sheets = readXlsx(bytes);
    expect(sheets?.map((s) => s.name)).toEqual(['First', 'Second']);
    expect(sheets?.[0]?.rows).toEqual([
      { row: 1, cells: ['Name', 'Qty', 'inline text', 'TRUE'] },
      { row: 3, cells: ['Alpha', '', '5', 'FALSE'] },
      { row: 4, cells: ['', '', '', 'Far'] },
    ]);
    expect(sheets?.[1]?.rows).toEqual([{ row: 1, cells: ['x'] }]);
  });

  it('keeps the 15 significant digits Excel shows for numbers with floating point noise', () => {
    const bytes = buildXlsx([
      { name: 'N', rows: [[{ n: '0.30000000000000004' }, { n: '1800' }, { n: '95.5' }, { n: '1E-3' }]] },
    ]);
    expect(readXlsx(bytes)?.[0]?.rows[0]?.cells).toEqual(['0.3', '1800', '95.5', '0.001']);
  });

  it('decodes XML entities and rich text, and trims the cells', () => {
    const bytes = buildXlsx([
      { name: 'A & B', rows: [['Tom &amp; Jerry <x> "q"', { inline: '  padded  ' }, 'é &#65;']] },
    ]);
    const sheets = readXlsx(bytes);
    expect(sheets?.[0]?.name).toBe('A & B');
    // The builder escapes its input, so the text round-trips exactly.
    expect(sheets?.[0]?.rows[0]?.cells).toEqual(['Tom &amp; Jerry <x> "q"', 'padded', 'é &#65;']);
  });

  it('decodes named and numeric entities written by Excel, and joins rich text runs', () => {
    const files = {
      'xl/workbook.xml': strToU8(
        '<workbook xmlns:r="r"><sheets><sheet name="S&amp;T" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      'xl/_rels/workbook.xml.rels': strToU8(
        '<Relationships><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/></Relationships>',
      ),
      'xl/sharedStrings.xml': strToU8(
        '<sst><si><r><t>Rich </t></r><r><rPr/><t xml:space="preserve">text &amp; &lt;b&gt; &#65;&#x42;</t></r><rPh><t>ignored</t></rPh></si></sst>',
      ),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row r="2"><c r="B2" t="s"><v>0</v></c><c r="D2" t="str"><v>a&quot;b&apos;</v></c></row><row r="5"/></sheetData></worksheet>',
      ),
    };
    const sheets = readXlsx(zipSync(files));
    expect(sheets).toEqual([
      { name: 'S&T', rows: [{ row: 2, cells: ['', 'Rich text & <b> AB', '', 'a"b\''] }] },
    ]);
  });

  it('returns null, without throwing, for bytes that are not a workbook', () => {
    expect(readXlsx(new Uint8Array())).toBeNull();
    expect(readXlsx(strToU8('just text, not a zip'))).toBeNull();
    expect(readXlsx(zipSync({ 'hello.txt': strToU8('hi') }))).toBeNull();
    const truncated = buildXlsx([{ name: 'S', rows: [['a']] }]).slice(0, 40);
    expect(readXlsx(truncated)).toBeNull();
  });
});
