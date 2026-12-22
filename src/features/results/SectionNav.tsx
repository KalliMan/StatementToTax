import { useMemo } from 'react';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { sectionFieldIds, type ResultSection } from '../../lib/resultSections';

export function SectionNav({ sections }: { sections: ResultSection[] }) {
  const { m } = useLanguageContext();
  const { state, selectSection } = useWizardContext();

  const progress = useMemo(
    () =>
      sections.map((section) => {
        const ids = sectionFieldIds(section);
        return { id: section.id, total: ids.length, done: ids.filter((id) => state.entered[id]).length };
      }),
    [sections, state.entered],
  );

  return (
    <nav className="section-nav" aria-label={m.results.sectionsTitle}>
      <h2 className="section-nav-title">{m.results.sectionsTitle}</h2>
      <ul className="section-nav-list">
        {progress.map(({ id, total, done }) => (
          <li key={id}>
            <button
              type="button"
              className={`section-nav-button${state.sectionId === id ? ' is-current' : ''}`}
              aria-current={state.sectionId === id ? 'true' : undefined}
              onClick={() => selectSection(id)}
            >
              <span className="section-nav-name">{m.results.sections[id]}</span>
              <span className="section-nav-progress">
                {total > 0 && done === total
                  ? m.results.allEntered
                  : format(m.results.progress, { done, total })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
