import { useMemo } from 'react';
import { WizardFooter } from '../../components/WizardFooter';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { downloadText } from '../../lib/download';
import { csvDownload } from './exportCsv';
import { ExplainPanel } from './ExplainPanel';
import { FormMirror } from './FormMirror';
import { OpenQuestionsPanel } from './OpenQuestionsPanel';
import { buildSections, findField } from './resultSections';
import { SectionNav } from './SectionNav';
import './results.css';

export function ResultsStep() {
  const { m } = useLanguageContext();
  const { state, goToStep, reset } = useWizardContext();
  const result = state.outcome?.status === 'ok' ? state.outcome.result : null;
  const sections = useMemo(() => (result ? buildSections(result) : []), [result]);

  if (result === null) return null;
  const section = sections.find((s) => s.id === state.sectionId) ?? sections[0];

  const download = () => {
    const file = csvDownload(sections, m, config.taxYear);
    downloadText(file.filename, file.text, file.mime);
  };

  return (
    <section className="results" aria-label={m.steps.results}>
      <div className="results-layout">
        <SectionNav sections={sections} />
        <div className="results-main">
          {section ? <FormMirror section={section} /> : null}
          <OpenQuestionsPanel result={result} />
        </div>
        <ExplainPanel result={result} field={findField(sections, state.selectedFieldId)} />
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
