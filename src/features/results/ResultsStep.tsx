import { useEffect, useMemo, useState } from 'react';
import { WizardFooter } from '../../components/WizardFooter';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { format } from '../../i18n/format';
import { downloadText } from '../../lib/download';
import { DeclarationView } from './declaration/DeclarationView';
import { csvDownload } from './exportCsv';
import { ExplainPanel } from './ExplainPanel';
import { FormMirror } from './FormMirror';
import { OpenQuestionsPanel } from './OpenQuestionsPanel';
import { buildSections, findField, firstFieldId, visibleSections } from './resultSections';
import { SectionNav } from './SectionNav';
import './results.css';

type ResultsView = 'form' | 'fields';

export function ResultsStep() {
  const { m } = useLanguageContext();
  const { state, goToStep, reset, selectField } = useWizardContext();
  const [view, setView] = useState<ResultsView>('form');
  const result = state.outcome?.status === 'ok' ? state.outcome.result : null;
  const sections = useMemo(() => (result ? visibleSections(result, buildSections(result)) : []), [result]);

  // The selected field may belong to a page that is not shown (for example Appendix 5 without sales).
  const selected = findField(sections, state.selectedFieldId);
  const fallbackFieldId = selected ? null : firstFieldId(sections);
  useEffect(() => {
    if (fallbackFieldId !== null) selectField(fallbackFieldId);
  }, [fallbackFieldId, selectField]);

  if (result === null) return null;
  const section = sections.find((s) => s.id === state.sectionId) ?? sections[0];

  const download = () => {
    const file = csvDownload(sections, m, config.taxYear);
    downloadText(file.filename, file.text, file.mime);
  };

  const views: { id: ResultsView; label: string }[] = [
    { id: 'form', label: m.declaration.viewForm },
    { id: 'fields', label: m.declaration.viewFields },
  ];

  return (
    <section className="results" aria-label={m.steps.results}>
      {sections.length > 0 ? (
        <div className="view-switch" role="group" aria-label={m.declaration.viewLabel}>
          {views.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="view-switch-button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <div className={`results-layout${view === 'form' ? ' is-declaration' : ''}`}>
        {view === 'fields' ? <SectionNav sections={sections} /> : null}
        <div className="results-main">
          {sections.length === 0 ? (
            <p className="form-empty">{format(m.results.nothingToDeclare, { year: config.taxYear })}</p>
          ) : view === 'form' ? (
            <DeclarationView sections={sections} result={result} />
          ) : section ? (
            <FormMirror section={section} />
          ) : null}
          <OpenQuestionsPanel result={result} />
        </div>
        <ExplainPanel result={result} field={selected ?? findField(sections, fallbackFieldId)} />
      </div>
      <p className="disclaimer">{m.results.disclaimer}</p>
      <WizardFooter
        onBack={() => goToStep(3)}
        onNext={download}
        nextLabel={m.nav.downloadCsv}
        extra={
          <button type="button" className="button button-secondary" onClick={reset}>
            {m.nav.startOver}
          </button>
        }
      />
    </section>
  );
}
