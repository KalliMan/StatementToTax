import { useMemo } from 'react';
import { config } from '../../../config';
import { useLanguageContext } from '../../../contexts/language/useLanguageContext';
import { format } from '../../../i18n/format';
import type { OkCalcResult, ResultSection } from '../resultSections';
import { DeclarationTable } from './DeclarationTable';
import { buildDeclaration, declText } from './declarationLayout';
import './declaration.css';

interface DeclarationViewProps {
  sections: ResultSection[]; // the visible sections
  result: OkCalcResult;
}

/** The pages of the annual return the user needs, filled in like the official form. */
export function DeclarationView({ sections, result }: DeclarationViewProps) {
  const { m } = useLanguageContext();
  const pages = useMemo(() => buildDeclaration(result, sections), [result, sections]);
  if (pages.length === 0) return null;

  const list = pages
    .map((page) => format(m.declaration.appendixNo, { n: page.appendixNumber }))
    .join(m.declaration.listJoin);

  return (
    <div className="decl-view">
      <p className="decl-main-note">{format(m.declaration.mainFormNote, { list })}</p>
      {pages.map((page) => (
        <section key={page.id} className="decl-page" aria-labelledby={`decl-title-${page.id}`}>
          <header className="decl-header">
            <div className="decl-header-main">
              <h2 id={`decl-title-${page.id}`} className="decl-title">
                {declText(m, page.titleKey)}
              </h2>
              <p className="decl-subtitle">{declText(m, page.subtitleKey)}</p>
              <p className="decl-attached">{m.declaration.attachedNote}</p>
            </div>
            <p className="decl-form-number">{format(m.declaration.formNumber, { n: page.formNumber })}</p>
          </header>
          {page.noteKey ? <p className="decl-note">{declText(m, page.noteKey)}</p> : null}
          {page.tables.map((table) => (
            <DeclarationTable key={table.id} table={table} sections={sections} />
          ))}
        </section>
      ))}
      <p className="form-notice">{format(m.results.formNotice, { year: config.taxYear })}</p>
    </div>
  );
}
