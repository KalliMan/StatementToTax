import { useCallback, useEffect, useMemo, useState } from 'react';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import type { UploadedFile } from '../../contexts/wizard/WizardActionTypes';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { prepare } from '../../pipeline';
import { readFileBytes } from '../../lib/readFile';

export interface UploadRow {
  id: string;
  name: string;
  status: 'recognized' | 'duplicate' | 'pdf' | 'unrecognized' | 'pending';
  detail: string; // for example "Revolut · Account statement · 10 rows"; empty when nothing is known
}

/** The uploaded files, their recognition status, and the pipeline's `prepare` step that runs whenever they change. */
export function useUploadedFiles() {
  const { m } = useLanguageContext();
  const { state, addFiles, removeFile, setPrepared } = useWizardContext();
  const { files, manualEntries, historyStart, prepared } = state;
  const [readError, setReadError] = useState<string | null>(null);

  // `prepare` is pure and fast; it runs again every time the files or the manual entries change.
  useEffect(() => {
    if (files.length === 0 && manualEntries.length === 0) {
      setPrepared(null);
      return;
    }
    setPrepared(
      prepare(
        files.map((f) => ({ name: f.name, bytes: f.bytes })),
        config.taxYear,
        manualEntries,
        historyStart,
      ),
    );
  }, [files, manualEntries, historyStart, setPrepared]);

  const add = useCallback(
    async (list: FileList | File[]) => {
      setReadError(null);
      try {
        const uploaded: UploadedFile[] = [];
        for (const file of Array.from(list)) {
          uploaded.push({ id: crypto.randomUUID(), name: file.name, bytes: await readFileBytes(file) });
        }
        if (uploaded.length > 0) addFiles(uploaded);
      } catch (error) {
        setReadError(error instanceof Error ? error.message : String(error));
      }
    },
    [addFiles],
  );

  const rows = useMemo<UploadRow[]>(() => {
    // The reports follow the order of the files; while `prepare` has not caught up, the rows are pending.
    const reports = prepared !== null && prepared.files.length === files.length ? prepared.files : null;
    return files.map((file, index) => {
      const report = reports?.[index];
      if (!report) return { id: file.id, name: file.name, status: 'pending', detail: '' };
      const parts: string[] = [];
      if (report.brokerId && report.brokerId in m.brokers) {
        parts.push(m.brokers[report.brokerId as keyof typeof m.brokers].name);
      }
      if (report.kind && report.kind in m.fileKinds) {
        parts.push(m.fileKinds[report.kind as keyof typeof m.fileKinds]);
      }
      if (report.rows !== undefined) parts.push(format(m.upload.rows, { count: report.rows }));
      return { id: file.id, name: file.name, status: report.status, detail: parts.join(' · ') };
    });
  }, [files, prepared, m]);

  return { rows, issues: prepared?.issues ?? [], readError, add, remove: removeFile };
}
