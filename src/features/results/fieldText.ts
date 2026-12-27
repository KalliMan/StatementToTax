import type { Language } from '../../contexts/language/LanguageActionTypes';
import { format } from '../../i18n/format';
import type { Messages } from '../../i18n/bg';
import { copyNumber } from '../../lib/clipboard';
import { countryName } from '../../lib/countries';
import { formatDate } from '../../lib/formatDate';
import { formatAmount, formatQuantity } from '../../lib/formatNumber';
import type { ResultBlock, ResultField, ResultSectionId } from '../../lib/resultSections';

/** The value as it is shown on screen. */
export function displayValue(field: ResultField, m: Messages, lang: Language): string {
  switch (field.kind) {
    case 'amount': {
      const text = formatAmount(field.value, lang);
      return field.currency ? `${text} ${field.currency}` : text;
    }
    case 'quantity':
      return formatQuantity(field.value, lang);
    case 'date':
      return formatDate(field.value);
    case 'country':
      return `${countryName(field.value, lang)} (${field.value})`;
    case 'text':
      return field.valueKey ? m.results.values[field.valueKey] : field.value;
  }
}

/** What the Copy button puts on the clipboard: the plain value, no grouping and no currency. */
export function copyValue(field: ResultField, m: Messages): string {
  switch (field.kind) {
    case 'amount':
    case 'quantity':
      return copyNumber(field.value);
    case 'date':
      return formatDate(field.value);
    case 'country':
      // The NAP portal is in Bulgarian and lists countries by name. CHECK WITH NAP PORTAL (Jan 2027)
      return countryName(field.value, 'bg');
    case 'text':
      return field.valueKey ? m.results.values[field.valueKey] : field.value;
  }
}

export function blockTitle(sectionId: ResultSectionId, block: ResultBlock, m: Messages): string {
  // Rows 3 to 6 of Appendix 3 belong to no single code.
  if (sectionId === 'app3' && block.titleParams.code === undefined) {
    const { expenseGroup, total } = m.results.blockTitle;
    return block.titleParams.percent === undefined ? total : format(expenseGroup, block.titleParams);
  }
  const byCode = sectionId === 'app3' || sectionId === 'app5' || sectionId === 'app6';
  return format(byCode ? m.results.blockTitle.app5 : m.results.blockTitle.row, block.titleParams);
}
