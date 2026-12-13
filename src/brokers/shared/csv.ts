import { parse } from 'papaparse';

export interface CsvRow {
  line: number; // 1-based line of the file as seen in a spreadsheet (header = 1)
  cells: string[]; // trimmed
}

/** Number of line breaks inside a cell (a CRLF counts once). */
function lineBreaksIn(cell: string): number {
  return (cell.match(/\r\n|\r|\n/g) ?? []).length;
}

/** Parses comma-separated text. Fully empty lines are skipped, but the line numbers of the other rows stay true. */
export function parseCsv(text: string): CsvRow[] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const parsed = parse<string[]>(source, { header: false, delimiter: ',', skipEmptyLines: false });
  const rows: CsvRow[] = [];
  let line = 1;
  for (const raw of parsed.data) {
    const cells = raw.map((cell) => cell.trim());
    if (cells.some((cell) => cell !== '')) rows.push({ line, cells });
    // A quoted cell may contain line breaks: the next row starts after them.
    line += 1 + raw.reduce((sum, cell) => sum + lineBreaksIn(cell), 0);
  }
  return rows;
}
