import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { useWizardContext } from '../contexts/wizard/useWizardContext';

/** After a reload: says that the answers were kept and the files were not, and lets the user delete the answers. */
export function RestoredNotice() {
  const { m } = useLanguageContext();
  const { clearAnswers } = useWizardContext();

  return (
    <div className="restored-notice" role="note">
      <p className="restored-notice-text">{m.restored.text}</p>
      <button type="button" className="button button-secondary" onClick={clearAnswers}>
        {m.restored.clear}
      </button>
    </div>
  );
}
