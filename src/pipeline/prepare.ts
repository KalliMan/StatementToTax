import { MANUAL_BROKER, manualToEvents } from '../brokers/manual';
import type { ManualEntry } from '../brokers/manual';
import { brokerById } from '../brokers/registry';
import type { DetectedFile, MigrationCandidate } from '../brokers/types';
import type { BrokerEvent } from '../core/events';
import type { Issue } from '../core/issues';
import { openQuestions } from '../tax/bg/openQuestions';
import type { OpenQuestionUse } from '../tax/bg/results';
import { detectFiles } from './detectFiles';
import type { InputFile } from './detectFiles';
import { findTransferCandidates } from './transfers';
import type { PreparedInput, SourcedInstrument } from './types';

/** Same id and option: the event ids are joined (without repeats). A question answered two ways stays two uses. The order follows the open-questions registry. */
export function mergeOpenQuestionUses(...lists: OpenQuestionUse[][]): OpenQuestionUse[] {
  const merged = new Map<string, OpenQuestionUse>();
  for (const use of lists.flat()) {
    const key = `${use.id}|${use.option}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...use, eventIds: [...use.eventIds] });
    } else {
      for (const id of use.eventIds) if (!existing.eventIds.includes(id)) existing.eventIds.push(id);
    }
  }
  const order = new Map(openQuestions.map((q, i) => [q.id as string, i]));
  return [...merged.values()].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/**
 * Recognises the files and reads them with their broker modules, then adds the events of the manual entries. Pure;
 * the rates are not needed yet.
 */
export function prepare(
  files: InputFile[],
  taxYear: number,
  manualEntries: ManualEntry[] = [],
  historyStart: Record<string, string> = {},
): PreparedInput {
  const { detected, reports, issues: detectionIssues } = detectFiles(files);
  const issues: Issue[] = [...detectionIssues];
  const events: BrokerEvent[] = [];
  const instruments: SourcedInstrument[] = [];
  const uses: OpenQuestionUse[][] = [];
  const migrationCandidates: MigrationCandidate[] = [];

  const byBroker = new Map<string, DetectedFile[]>();
  for (const file of detected) {
    const group = byBroker.get(file.brokerId) ?? [];
    group.push(file);
    byBroker.set(file.brokerId, group);
  }
  for (const [brokerId, group] of byBroker) {
    const module = brokerById(brokerId);
    if (!module) continue;
    // Only modules that support it ever see the start date.
    const startDate = module.supportsStartDate ? historyStart[brokerId] : undefined;
    const output = module.read(group, startDate === undefined ? { taxYear } : { taxYear, startDate });
    events.push(...output.events);
    instruments.push(...output.instruments.map((instrument) => ({ broker: brokerId, instrument })));
    issues.push(...output.issues);
    uses.push(output.openQuestionUses);
    migrationCandidates.push(...(output.migrationCandidates ?? []));
    for (const report of reports) {
      const rows = output.rowCounts[report.name];
      if (rows !== undefined) report.rows = rows;
    }
  }
  if (manualEntries.length > 0) {
    const manual = manualToEvents(manualEntries);
    events.push(...manual.events);
    instruments.push(...manual.instruments.map((instrument) => ({ broker: MANUAL_BROKER, instrument })));
  }
  const transferCandidates = findTransferCandidates(events);
  return {
    taxYear,
    files: reports,
    events,
    instruments,
    issues,
    openQuestionUses: mergeOpenQuestionUses(...uses),
    migrationCandidates,
    transferCandidates,
  };
}
