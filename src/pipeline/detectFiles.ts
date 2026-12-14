import { brokerModules } from '../brokers/registry';
import type { DecodedFile, DetectedFile } from '../brokers/types';
import { config } from '../config';
import type { Issue } from '../core/issues';
import type { FileReport } from './types';

export interface InputFile {
  name: string;
  bytes: Uint8Array;
}

function fileIssue(code: Issue['code'], severity: Issue['severity'], file: string): Issue {
  return { severity, code, source: { broker: '', file, row: 0 }, params: { file } };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function isPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46
  );
}

function decodeUtf8(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Blocks when more distinct brokers than `limit` were recognised. `null` means no limit. */
export function checkBrokerLimit(reports: FileReport[], limit: number | null): Issue[] {
  if (limit === null) return [];
  const brokers = new Set(reports.filter((r) => r.status === 'recognized').map((r) => r.brokerId));
  if (brokers.size <= limit) return [];
  return [
    {
      severity: 'blocking',
      code: 'broker-limit',
      source: { broker: '', file: '', row: 0 },
      params: { limit: String(limit) },
    },
  ];
}

/** Decodes the files and finds out which broker module reads each one. */
export function detectFiles(files: InputFile[]): {
  detected: DetectedFile[];
  reports: FileReport[];
  issues: Issue[];
} {
  const detected: DetectedFile[] = [];
  const reports: FileReport[] = [];
  const issues: Issue[] = [];
  const seen: Uint8Array[] = [];

  for (const file of files) {
    if (seen.some((bytes) => sameBytes(bytes, file.bytes))) {
      reports.push({ name: file.name, status: 'duplicate' });
      issues.push(fileIssue('file-duplicate', 'warning', file.name));
      continue;
    }
    seen.push(file.bytes);

    if (isPdf(file.bytes)) {
      reports.push({ name: file.name, status: 'pdf' });
      issues.push(fileIssue('file-is-pdf', 'blocking', file.name));
      continue;
    }

    const decoded: DecodedFile = { name: file.name, bytes: file.bytes, text: decodeUtf8(file.bytes) };
    // Every module looks at the bytes (an .xlsx is not text); a module that reads text returns null when it is null.
    let found: { brokerId: string; kind: string } | null = null;
    for (const module of brokerModules) {
      const kind = module.detect(decoded);
      if (kind !== null) {
        found = { brokerId: module.id, kind };
        break;
      }
    }
    if (found === null) {
      reports.push({ name: file.name, status: 'unrecognized' });
      issues.push(fileIssue('file-not-recognized', 'blocking', file.name));
      continue;
    }
    detected.push({ ...decoded, brokerId: found.brokerId, kind: found.kind });
    reports.push({ name: file.name, status: 'recognized', brokerId: found.brokerId, kind: found.kind });
  }

  issues.push(...checkBrokerLimit(reports, config.freeTierBrokerLimit));
  return { detected, reports, issues };
}
