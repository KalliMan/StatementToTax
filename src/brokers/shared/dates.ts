const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function isoDate(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** '03/17/2022' (month first) → '2022-03-17'. Null when the text is another form or the day does not exist. */
export function parseUsDate(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  return isoDate(Number(m[3]), Number(m[1]), Number(m[2]));
}

/** '14-OCT-2019' (English month, any case) → '2019-10-14'. Null when the text is another form or the day does not exist. */
export function parseDayMonYear(text: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const month = MONTHS.indexOf((m[2] as string).toUpperCase()) + 1;
  if (month === 0) return null;
  return isoDate(Number(m[3]), month, Number(m[1]));
}
