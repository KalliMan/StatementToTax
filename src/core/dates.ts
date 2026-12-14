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

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

function wallClockFormat(zone: string): Intl.DateTimeFormat {
  let format = zoneFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    zoneFormats.set(zone, format);
  }
  return format;
}

/** Offset of `zone` from UTC at an instant, in whole minutes (east positive). */
function offsetMinutes(zone: string, instantMs: number): number {
  const parts = Object.fromEntries(
    wallClockFormat(zone)
      .formatToParts(new Date(instantMs))
      .map((p) => [p.type, p.value]),
  );
  const wallAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return Math.round((wallAsUtc - Math.floor(instantMs / 1000) * 1000) / 60000);
}

function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/**
 * Turns a wall-clock date and time in an IANA zone into an ISO 8601 time with that zone's UTC offset at that moment
 * ('2026-07-01', '09:30:00', 'America/New_York' → '2026-07-01T09:30:00-04:00'). Throws when the input is not a valid
 * date and 'HH:MM[:SS]' time, or when the wall time does not exist (clocks moved forward) or happens twice (clocks
 * moved back): the instant would be a guess.
 */
export function zonedTimeToIso(date: string, time: string, zone: string): string {
  assertDateOnly(date);
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59 || Number(m[3] ?? '0') > 59) {
    throw new Error(`Invalid time: ${time}`);
  }
  const clock = `${m[1]}:${m[2]}:${m[3] ?? '00'}`;
  const [year, month, day] = assertDateOnly(date);
  const wallMs = Date.UTC(year, month - 1, day, Number(m[1]), Number(m[2]), Number(m[3] ?? '0'));
  // Offsets a day before and after bracket every offset the zone can have at this wall time.
  const candidates = new Set([
    offsetMinutes(zone, wallMs - 86_400_000),
    offsetMinutes(zone, wallMs + 86_400_000),
  ]);
  const valid = [...candidates].filter((offset) => offsetMinutes(zone, wallMs - offset * 60_000) === offset);
  if (valid.length !== 1) throw new Error(`Ambiguous or non-existent time: ${date} ${time} in ${zone}`);
  return `${date}T${clock}${formatOffset(valid[0] as number)}`;
}
