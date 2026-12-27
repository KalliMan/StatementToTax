import { useEffect, useMemo, useState } from 'react';
import { WizardFooter } from '../../components/WizardFooter';
import { YearNotice } from '../../components/YearNotice';
import { config } from '../../config';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../contexts/wizard/useWizardContext';
import { useYearOver } from '../../contexts/wizard/useYearOver';
import { format } from '../../i18n/format';
import { downloadText } from '../../lib/download';
import { DeclarationView } from './declaration/DeclarationView';
import { BeforeYouStart } from './BeforeYouStart';
import { ChosenCountries } from './ChosenCountries';
import { CryptoSummary } from './CryptoSummary';
import { csvDownload } from './exportCsv';
import { ExplainPanel } from './ExplainPanel';
import { FormMirror } from './FormMirror';
import { OpenQuestionsPanel } from './OpenQuestionsPanel';
import { PayoutSummary } from './PayoutSummary';
import { buildSections, findField, firstFieldId, visibleSections } from '../../lib/resultSections';
import { SectionNav } from './SectionNav';
import './results.css';

type ResultsView = 'form' | 'fields';

export function ResultsStep() {
  const { m } = useLanguageContext();
  const { state, goToStep, reset, selectField } = useWizardContext();
  const [view, setView] = useState<ResultsView>('form');
  const yearOver = useYearOver();
  const result = state.outcome?.status === 'ok' ? state.outcome.result : null;
  const countryQuestions = state.outcome?.status === 'ok' ? state.outcome.countryQuestions : [];
  const sections = useMemo(() => (result ? visibleSections(result, buildSections(result)) : []), [result]);

  // The declaration view starts with nothing selected, so the explanation dock stays closed until a cell is clicked.
  const hasResult = result !== null;
  useEffect(() => {
    if (hasResult) selectField(null);
  }, [hasResult, selectField]);

  const chooseView = (next: ResultsView) => {
    setView(next);
    // The field view always has a field selected; the selection may have been cleared or may be on a hidden page.
    if (next === 'fields' && findField(sections, state.selectedFieldId) === undefined) {
      selectField(firstFieldId(sections));
    }
  };

  if (result === null) return null;
  // Payouts marked as a trader's income have no form fields: with nothing else there is no section at all.
  const business = result.businessPayouts.length > 0;
  const onlyBusiness = business && sections.length === 0;
  const section = sections.find((s) => s.id === state.sectionId) ?? sections[0];

  const selected = findField(sections, state.selectedFieldId);
  const dockOpen = view === 'form' && selected !== undefined;

  const download = () => {
    const file = csvDownload(sections, m, config.taxYear, !yearOver);
    downloadText(file.filename, file.text, file.mime);
  };

  const views: { id: ResultsView; label: string }[] = [
    { id: 'form', label: m.declaration.viewForm },
    { id: 'fields', label: m.declaration.viewFields },
  ];

  return (
    <section className={`results${dockOpen ? ' has-dock' : ''}`} aria-label={m.steps.results}>
      <YearNotice />
      <ChosenCountries questions={countryQuestions} rows={result.appendix8Part1} />
      {sections.length > 0 ? (
        <div className="view-switch" role="group" aria-label={m.declaration.viewLabel}>
          {views.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="view-switch-button"
              aria-pressed={view === id}
              onClick={() => chooseView(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {sections.length > 0 || business ? <BeforeYouStart result={result} sections={sections} /> : null}
      <div className={`results-layout${view === 'form' ? ' is-declaration' : ''}`}>
        {view === 'fields' ? <SectionNav sections={sections} /> : null}
        <div className="results-main">
          {onlyBusiness ? null : sections.length === 0 ? (
            <p className="form-empty">{format(m.results.nothingToDeclare, { year: config.taxYear })}</p>
          ) : view === 'form' ? (
            <DeclarationView sections={sections} result={result} />
          ) : section ? (
            <FormMirror section={section} />
          ) : null}
          <PayoutSummary result={result} />
          <CryptoSummary result={result} />
          <OpenQuestionsPanel result={result} />
        </div>
        {view === 'fields' ? <ExplainPanel result={result} field={selected} /> : null}
      </div>
      {dockOpen ? (
        <div className="explain-dock">
          <button type="button" className="explain-dock-close" onClick={() => selectField(null)}>
            {m.declaration.closeExplain}
          </button>
          <ExplainPanel result={result} field={selected} />
        </div>
      ) : null}
      <p className="disclaimer">{m.results.disclaimer}</p>
      <WizardFooter
        onBack={() => goToStep(3)}
        onNext={onlyBusiness ? undefined : download}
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
