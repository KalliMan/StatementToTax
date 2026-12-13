import type { ChangeEvent } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { format } from '../../i18n/format';
import { ManualEntryForm } from './ManualEntryForm';
import { ManualEntryTable } from './ManualEntryTable';
import { useManualEntryForm } from './useManualEntryForm';
import './manualEntry.css';

/** Typing in what no file covers: the form, the list of entries, and saving them to / loading them from a JSON file. */
export function ManualEntryPanel() {
  const { m } = useLanguageContext();
  const form = useManualEntryForm();
  const t = m.manualEntry;

  const onLoad = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const [file] = Array.from(input.files ?? []);
    if (file) void form.loadFromFile(file);
    input.value = ''; // the same file can be loaded again
  };

  return (
    <section className="manual-panel" aria-labelledby="manual-title">
      <h3 id="manual-title" className="manual-title">
        {t.title}
      </h3>
      <p className="manual-lead">{t.lead}</p>

      <ManualEntryForm form={form} />

      <ManualEntryTable form={form} />

      <div className="manual-files">
        <button
          type="button"
          className="button button-secondary"
          disabled={form.entries.length === 0}
          onClick={form.saveToFile}
        >
          {t.saveFile}
        </button>
        <label className="button button-secondary manual-load">
          {t.loadFile}
          <input type="file" className="visually-hidden" accept=".json,application/json" onChange={onLoad} />
        </label>
      </div>

      {form.loadFailure ? (
        <p className="manual-load-error" role="alert">
          {format(t.loadErrors[form.loadFailure.key], { index: form.loadFailure.index ?? 0 })}
        </p>
      ) : null}
    </section>
  );
}
