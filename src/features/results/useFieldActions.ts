import { useCallback, useState } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { copyText } from '../../lib/clipboard';
import { copyValue } from './fieldText';
import type { ResultField } from '../../lib/resultSections';

const STACKED_QUERY = '(max-width: 899px)';

/** What a click on a field's value, its "Copy" button and its "Show the calculation" button do. */
export function useFieldActions() {
  const { m } = useLanguageContext();
  const { state, toggleEntered, selectField } = useWizardContext();
  const [copyFailed, setCopyFailed] = useState<Record<string, boolean>>({});

  /** Copy marks the field as entered; pressing it again on a marked field removes the mark and copies nothing. */
  const toggleCopy = useCallback(
    async (field: ResultField) => {
      const wasEntered = state.entered[field.id] === true;
      toggleEntered(field.id);
      setCopyFailed((prev) => ({ ...prev, [field.id]: false }));
      if (wasEntered) return;
      const copied = await copyText(copyValue(field, m));
      if (!copied) setCopyFailed((prev) => ({ ...prev, [field.id]: true }));
    },
    [m, state.entered, toggleEntered],
  );

  /** On a narrow screen the explanation is below the form, so scroll to it. */
  const showExplanation = useCallback(
    (fieldId: string) => {
      selectField(fieldId);
      if (window.matchMedia?.(STACKED_QUERY).matches) {
        document.getElementById('explain-panel')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    },
    [selectField],
  );

  return { toggleCopy, copyFailed, showExplanation, selectField };
}
