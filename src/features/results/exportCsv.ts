import { dec } from '../../core/decimal';
import type { Messages } from '../../i18n/bg';
import { formatDate } from '../../lib/formatDate';
import { blockTitle, copyValue } from './fieldText';
import type { ResultField, ResultSection } from '../../lib/resultSections';

const SEPARATOR = ';';
const NEWLINE = '\r\n';
const BOM = '﻿';

/** Text that starts like a formula must not be run as one when the file is opened in a spreadsheet. */
function neutraliseFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function escapeCell(text: string): string {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvValue(field: ResultField, m: Messages): string {
  switch (field.kind) {
    case 'amount':
    case 'quantity': {
      dec(field.value); // throws if it is not a number
      // Decimal comma, no grouping: a Bulgarian spreadsheet reads '10.12' as a date or as text.
      const number = field.value.replace('.', ',');
      return field.currency ? `${number} ${field.currency}` : number;
    }
    case 'date':
      return formatDate(field.value);
    case 'country':
      return field.value;
    case 'text':
      return neutraliseFormula(copyValue(field, m));
  }
}

/** All result rows: section, row, field label, value. ';' separated, CRLF, ',' as the decimal separator. */
export function resultsToCsv(sections: ResultSection[], m: Messages): string {
  const lines: string[] = [m.results.csvHeader];
  for (const section of sections) {
    for (const block of section.blocks) {
      for (const field of block.fields) {
        lines.push(
          [
            m.results.sections[section.id],
            neutraliseFormula(blockTitle(section.id, block, m)),
            m.results.fields[field.labelKey],
            csvValue(field, m),
          ]
            .map(escapeCell)
            .join(SEPARATOR),
        );
      }
    }
  }
  return lines.join(NEWLINE) + NEWLINE;
}

/**
 * The file to save: UTF-8 with a byte order mark, so that Excel shows Cyrillic correctly. A file saved before the
 * tax year is over says so in its name, because it outlives the notice on screen.
 */
export function csvDownload(
  sections: ResultSection[],
  m: Messages,
  taxYear: number,
  preliminary = false,
): { filename: string; text: string; mime: string } {
  return {
    filename: `statementtotax-${taxYear}${preliminary ? '-preliminary' : ''}.csv`,
    text: BOM + resultsToCsv(sections, m),
    mime: 'text/csv;charset=utf-8',
  };
}
