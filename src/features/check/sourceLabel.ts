import type { SourceRef } from '../../core/events';
import { format } from '../../i18n/format';
import type { Messages } from '../../i18n/bg';

/** 'file.csv, row 12 (2026-03-01 10:00 UTC)': where a crypto question comes from. No business logic. */
export function sourceLabel(source: SourceRef, time: string, m: Messages): string {
  const where = format(m.check.where, { file: source.file, row: String(source.row) });
  const shown = /T(\d{2}:\d{2})/.exec(time);
  return shown ? `${where} · ${time.slice(0, 10)} ${shown[1]} UTC` : where;
}
