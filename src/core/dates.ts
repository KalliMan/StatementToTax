const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

const sofiaFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Sofia',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function isValidDate(year: number, month: number, day: number): boolean {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function assertDateOnly(date: string): [number, number, number] {
  const m = DATE_ONLY.exec(date);
  if (!m) throw new Error(`Invalid date: ${date}`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidDate(year, month, day)) throw new Error(`Invalid date: ${date}`);
  return [year, month, day];
}

/** 'YYYY-MM-DD' Sofia calendar date of an ISO time. Date-only input is returned unchanged. Throws on invalid input. */
export function sofiaDate(time: string): string {
  if (DATE_ONLY.test(time)) {
    assertDateOnly(time);
    return time;
  }
  if (!DATE_TIME.test(time)) throw new Error(`Invalid time: ${time}`);
  const instant = new Date(time);
  if (Number.isNaN(instant.getTime())) throw new Error(`Invalid time: ${time}`);
  const parts = Object.fromEntries(sofiaFormat.formatToParts(instant).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Adds days to a 'YYYY-MM-DD' date (negative to go back). */
export function addDays(date: string, days: number): string {
  const [year, month, day] = assertDateOnly(date);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return d.toISOString().slice(0, 10);
}

export function yearOf(date: string): number {
  assertDateOnly(date);
  return Number(date.slice(0, 4));
}
