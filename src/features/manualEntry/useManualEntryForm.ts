import { useCallback, useState } from 'react';
import { entriesFromJson, entriesToJson, validateManualEntry } from '../../brokers/manual';
import type {
  ManualDraft,
  ManualEntry,
  ManualFieldError,
  ManualKind,
  ManualLoadError,
} from '../../brokers/manual';
import { config } from '../../config';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { downloadText } from '../../lib/download';
import { readFileBytes } from '../../lib/readFile';

export type ManualField = Exclude<keyof ManualDraft, 'kind'>;
export type ManualErrors = Partial<Record<string, ManualFieldError['key']>>;
export interface ManualLoadFailure {
  key: ManualLoadError;
  index?: number;
}

const SAVE_FILE_NAME = 'statementtotax-manual.json';

function emptyDraft(kind: ManualKind): ManualDraft {
  return {
    kind,
    label: '',
    name: '',
    isin: '',
    country: '',
    instrumentKind: 'share',
    date: '',
    currency: '',
    quantity: '',
    totalCost: '',
    proceeds: '',
    gross: '',
    taxWithheld: '',
    from: '',
    to: '',
    tool: '',
    amount: '',
  };
}

function draftOf(entry: ManualEntry): ManualDraft {
  if (entry.kind === 'split') {
    return { ...emptyDraft('split'), label: entry.label, date: entry.date, from: entry.from, to: entry.to };
  }
  if (entry.kind === 'payout') {
    const { tool, date, currency, amount, taxWithheld } = entry;
    return { ...emptyDraft('payout'), tool, date, currency, amount, taxWithheld };
  }
  const draft: ManualDraft = {
    ...emptyDraft(entry.kind),
    label: entry.label,
    name: entry.name ?? '',
    isin: entry.isin ?? '',
    country: entry.country,
    instrumentKind: entry.instrumentKind,
    date: entry.date,
    currency: entry.currency,
  };
  switch (entry.kind) {
    case 'lot':
      return { ...draft, quantity: entry.quantity, totalCost: entry.totalCost };
    case 'sale':
      return { ...draft, quantity: entry.quantity, proceeds: entry.proceeds };
    case 'dividend':
      return { ...draft, gross: entry.gross, taxWithheld: entry.taxWithheld };
  }
}

/** The state of the manual entry form and the actions of the panel: add, edit, remove, save to and load from a file. */
export function useManualEntryForm() {
  const { state, addManualEntry, updateManualEntry, removeManualEntry, setManualEntries } =
    useWizardContext();
  const entries = state.manualEntries;
  const [draft, setDraft] = useState<ManualDraft>(() => emptyDraft('lot'));
  const [errors, setErrors] = useState<ManualErrors>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loadFailure, setLoadFailure] = useState<ManualLoadFailure | null>(null);

  const setKind = useCallback((kind: ManualKind) => {
    setDraft((current) => ({ ...current, kind }));
    setErrors({});
  }, []);

  const setField = useCallback((field: ManualField, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (current[field] === undefined) return current;
      const { [field]: _removed, ...rest } = current;
      void _removed;
      return rest;
    });
  }, []);

  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setDraft((current) => emptyDraft(current.kind));
    setErrors({});
  }, []);

  /** Validates the form and adds or updates the entry. Returns the first field with an error, or null when saved. */
  const submit = useCallback((): string | null => {
    const result = validateManualEntry(draft, config.taxYear, editingId ?? crypto.randomUUID());
    if ('errors' in result) {
      const found: ManualErrors = {};
      for (const error of result.errors) found[error.field] ??= error.key;
      setErrors(found);
      return result.errors[0]?.field ?? null;
    }
    if (editingId === null) addManualEntry(result.entry);
    else updateManualEntry(result.entry);
    setEditingId(null);
    setDraft(emptyDraft(draft.kind));
    setErrors({});
    return null;
  }, [draft, editingId, addManualEntry, updateManualEntry]);

  const startEdit = useCallback((entry: ManualEntry) => {
    setEditingId(entry.id);
    setDraft(draftOf(entry));
    setErrors({});
  }, []);

  const remove = useCallback(
    (id: string) => {
      if (id === editingId) cancelEdit();
      removeManualEntry(id);
    },
    [editingId, cancelEdit, removeManualEntry],
  );

  const saveToFile = useCallback(() => {
    downloadText(SAVE_FILE_NAME, entriesToJson(entries), 'application/json');
  }, [entries]);

  /** Replaces the entries with those of a saved file; one invalid entry rejects the whole file. */
  const loadFromFile = useCallback(
    async (file: File) => {
      setLoadFailure(null);
      let text: string;
      try {
        text = new TextDecoder('utf-8').decode(await readFileBytes(file));
      } catch {
        setLoadFailure({ key: 'invalidFile' });
        return;
      }
      const result = entriesFromJson(text, config.taxYear);
      if ('error' in result) {
        setLoadFailure({ key: result.error, index: result.index });
        return;
      }
      setManualEntries(result.entries);
      cancelEdit();
    },
    [setManualEntries, cancelEdit],
  );

  return {
    entries,
    draft,
    errors,
    editingId,
    loadFailure,
    setKind,
    setField,
    submit,
    cancelEdit,
    startEdit,
    remove,
    saveToFile,
    loadFromFile,
  };
}

export type ManualEntryForm = ReturnType<typeof useManualEntryForm>;
