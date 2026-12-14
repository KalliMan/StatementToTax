import { strFromU8, unzipSync } from 'fflate';
import { Dec } from '../../core/decimal';

export interface XlsxSheet {
  name: string;
  rows: { row: number; cells: string[] }[]; // cells by column index (A=0), '' where empty; trimmed; empty rows left out
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(amp|lt|gt|quot|apos));/g, (whole, hex, decimal, name) => {
    if (name !== undefined) return ENTITIES[name as string] ?? whole;
    const code = hex !== undefined ? parseInt(hex as string, 16) : parseInt(decimal as string, 10);
    try {
      return String.fromCodePoint(code);
    } catch {
      return whole;
    }
  });
}

/** Reads the attributes of one tag's attribute text: ` r="A1" t="s"` → { r: 'A1', t: 's' }. */
function attributesOf(text: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const m of text.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attributes[m[1] as string] = decodeEntities((m[2] ?? m[3]) as string);
  }
  return attributes;
}

/** The text of every `<t>` in a piece of XML, joined (rich text). Phonetic runs are left out. */
function textOf(xml: string): string {
  const withoutPhonetic = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let text = '';
  for (const m of withoutPhonetic.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) text += m[1] ?? '';
  return decodeEntities(text);
}

function sharedStringsOf(xml: string | undefined): string[] {
  if (xml === undefined) return [];
  const strings: string[] = [];
  for (const m of xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) strings.push(textOf(m[1] ?? ''));
  return strings;
}

/** 'A' → 0, 'B' → 1, 'AA' → 26. Returns null for anything that is not column letters. */
function columnIndex(letters: string): number | null {
  if (!/^[A-Z]{1,3}$/.test(letters)) return null;
  let index = 0;
  for (const ch of letters) index = index * 26 + (ch.charCodeAt(0) - 64);
  return index - 1;
}

/** Excel stores doubles: keep the 15 significant digits Excel shows ('0.30000000000000004' → '0.3'). */
function normaliseNumber(text: string): string {
  try {
    return new Dec(text).toSignificantDigits(15).toFixed();
  } catch {
    return text;
  }
}

function cellValue(type: string | undefined, body: string, shared: string[]): string {
  const valueText = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
  switch (type) {
    case 's': {
      const index = valueText === undefined ? NaN : parseInt(valueText.trim(), 10);
      return shared[index] ?? '';
    }
    case 'inlineStr':
      return textOf(/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body)?.[1] ?? '');
    case 'b':
      return valueText?.trim() === '1' ? 'TRUE' : 'FALSE';
    case 'str':
    case 'e':
    case 'd':
      return decodeEntities(valueText ?? '');
    default:
      return valueText === undefined ? '' : normaliseNumber(decodeEntities(valueText).trim());
  }
}

function sheetRows(xml: string, shared: string[]): XlsxSheet['rows'] {
  const rows: XlsxSheet['rows'] = [];
  let rowNumber = 0;
  for (const rowMatch of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowAttributes = attributesOf(rowMatch[1] ?? '');
    const declared = rowAttributes['r'] === undefined ? NaN : parseInt(rowAttributes['r'], 10);
    rowNumber = Number.isNaN(declared) ? rowNumber + 1 : declared;
    const cells: string[] = [];
    let nextColumn = 0;
    for (const cellMatch of (rowMatch[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = attributesOf(cellMatch[1] ?? '');
      const reference = /^([A-Z]+)\d+$/.exec(attributes['r'] ?? '');
      const column = reference ? columnIndex(reference[1] as string) : null;
      const index = column ?? nextColumn;
      nextColumn = index + 1;
      while (cells.length < index) cells.push('');
      cells[index] = cellValue(attributes['t'], cellMatch[2] ?? '', shared).trim();
    }
    if (cells.some((cell) => cell !== '')) rows.push({ row: rowNumber, cells });
  }
  return rows;
}

function partText(files: Record<string, Uint8Array>, path: string): string | undefined {
  const bytes = files[path];
  return bytes === undefined ? undefined : strFromU8(bytes);
}

/** Resolves a relationship target ('worksheets/sheet1.xml' or '/xl/worksheets/sheet1.xml') to a path in the zip. */
function targetPath(target: string): string {
  return target.startsWith('/') ? target.slice(1) : `xl/${target}`;
}

/** Returns null if the bytes are not a readable xlsx (not a zip, or no workbook.xml). Never throws. */
export function readXlsx(bytes: Uint8Array): XlsxSheet[] | null {
  try {
    const files = unzipSync(bytes, {
      filter: (f) =>
        f.name === 'xl/workbook.xml' ||
        f.name === 'xl/_rels/workbook.xml.rels' ||
        f.name === 'xl/sharedStrings.xml' ||
        /^xl\/worksheets\/[^/]+\.xml$/.test(f.name),
    });
    const workbook = partText(files, 'xl/workbook.xml');
    if (workbook === undefined) return null;
    const shared = sharedStringsOf(partText(files, 'xl/sharedStrings.xml'));

    const targets = new Map<string, string>();
    for (const m of (partText(files, 'xl/_rels/workbook.xml.rels') ?? '').matchAll(
      /<Relationship\b([^>]*?)\/?>/g,
    )) {
      const attributes = attributesOf(m[1] ?? '');
      if (attributes['Id'] !== undefined && attributes['Target'] !== undefined) {
        targets.set(attributes['Id'], attributes['Target']);
      }
    }

    const sheets: XlsxSheet[] = [];
    for (const m of workbook.matchAll(/<sheet\b([^>]*?)\/?>/g)) {
      const attributes = attributesOf(m[1] ?? '');
      const relationship = attributes['r:id'];
      const name = attributes['name'];
      const target = relationship === undefined ? undefined : targets.get(relationship);
      if (name === undefined || target === undefined) continue;
      const xml = partText(files, targetPath(target));
      if (xml === undefined) continue;
      sheets.push({ name, rows: sheetRows(xml, shared) });
    }
    return sheets;
  } catch {
    return null;
  }
}
