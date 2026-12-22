import { config } from '../../../config';
import { useLanguageContext } from '../../../contexts/language/useLanguageContext';
import { useWizardContext } from '../../../contexts/wizard/useWizardContext';
import { format } from '../../../i18n/format';
import { formatAmount } from '../../../lib/formatNumber';
import { displayValue } from '../fieldText';
import { findField, type ResultField, type ResultSection } from '../../../lib/resultSections';
import { useFieldActions } from '../useFieldActions';
import { declText, type DeclCell, type DeclTable } from './declarationLayout';

/** The docked explanation covers the lower part of the screen (see .decl-dock); keep the clicked cell above it. */
const DOCK_TOP = 0.55;

function keepAboveDock(element: HTMLElement): void {
  const rect = element.getBoundingClientRect();
  if (rect.bottom > window.innerHeight * DOCK_TOP) {
    window.scrollBy?.({ top: rect.bottom - window.innerHeight * DOCK_TOP + 16, behavior: 'smooth' });
  }
}

interface DeclarationTableProps {
  table: DeclTable;
  sections: ResultSection[];
}

function CopyIcon() {
  return (
    <svg className="decl-copy-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <rect
        x="5.5"
        y="5.5"
        width="8"
        height="8"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H3.5A1.5 1.5 0 0 0 2 3v5.5A1.5 1.5 0 0 0 3.5 10H4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** One table of the return as a real table: headings, a row of column numbers, and the filled-in rows. */
export function DeclarationTable({ table, sections }: DeclarationTableProps) {
  const { lang, m } = useLanguageContext();
  const { state } = useWizardContext();
  const { toggleCopy, copyFailed, selectField } = useFieldActions();
  const text = (key: string) => declText(m, key);
  const captionId = `decl-caption-${table.id}`;
  const columnId = (index: number) => `decl-${table.id}-col-${index}`;

  const { groupHeader } = table;
  const groupEnd = groupHeader ? groupHeader.fromColumn + groupHeader.span : 0;
  const inGroup = (index: number) =>
    groupHeader !== undefined && index >= groupHeader.fromColumn && index < groupEnd;

  const renderField = (field: ResultField, columnIndex: number) => {
    const entered = state.entered[field.id] === true;
    const selected = state.selectedFieldId === field.id;
    const label = m.results.fields[field.labelKey];
    // Text and country cells may wrap; numbers, dates and amounts never do. Only the payer's name breaks anywhere.
    const classes = [
      'decl-field',
      field.kind === 'text' || field.kind === 'country' ? 'is-text' : '',
      field.labelKey === 'payer' ? 'is-payer' : '',
      entered ? 'is-entered' : '',
      selected ? 'is-selected' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <td key={field.id} className={classes}>
        <div className="decl-cell">
          <button
            type="button"
            className="decl-value"
            aria-pressed={selected}
            aria-describedby={columnId(columnIndex)}
            onClick={(event) => {
              selectField(field.id);
              keepAboveDock(event.currentTarget);
            }}
          >
            {displayValue(field, m, lang)}
          </button>
          <button
            type="button"
            className={`decl-copy${entered ? ' is-entered' : ''}`}
            aria-pressed={entered}
            aria-label={format(m.declaration.copyCell, { label })}
            title={format(m.declaration.copyCell, { label })}
            onClick={() => void toggleCopy(field)}
          >
            {entered ? <span aria-hidden="true">✓</span> : <CopyIcon />}
          </button>
        </div>
      </td>
    );
  };

  /** Renders one cell; `columnIndex` is the index of the column where the cell starts. */
  const renderCell = (cell: DeclCell, key: string, columnIndex: number) => {
    switch (cell.kind) {
      case 'field': {
        const field = findField(sections, cell.fieldId);
        if (!field) throw new Error(`Unknown field ${cell.fieldId}`);
        return renderField(field, columnIndex);
      }
      case 'computed':
        return (
          <td key={key} className="decl-computed" title={m.declaration.portalComputes}>
            {formatAmount(cell.value, lang)}
          </td>
        );
      case 'fixed':
        return (
          <td key={key} className="decl-fixed">
            {cell.text}
            {cell.note ? <span className="decl-row-note">{cell.note}</span> : null}
          </td>
        );
      case 'label':
        return (
          <td key={key} colSpan={cell.span} className="decl-label">
            {text(cell.textKey)}
          </td>
        );
      case 'blank':
        return <td key={key} className="decl-blank" />;
    }
  };

  const failedIds = table.rows
    .flatMap((row) => row.cells)
    .flatMap((cell) => (cell.kind === 'field' && copyFailed[cell.fieldId] ? [cell.fieldId] : []));

  return (
    <div className="decl-table-block">
      <div className="decl-table-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
        <table className={`decl-table decl-table-${table.id}`}>
          <caption id={captionId} className="decl-caption">
            <span className="decl-caption-text">
              {table.titleKeys.map((key) => (
                <span key={key} className="decl-caption-line">
                  {text(key)}
                </span>
              ))}
            </span>
          </caption>
          <thead>
            {groupHeader ? (
              <>
                <tr>
                  {table.columns.map((column, index) =>
                    inGroup(index) ? (
                      index === groupHeader.fromColumn ? (
                        <th key="group" colSpan={groupHeader.span} scope="colgroup" className="decl-group">
                          {text(groupHeader.labelKey)}
                        </th>
                      ) : null
                    ) : (
                      <th key={index} id={columnId(index)} rowSpan={2} scope="col">
                        {text(column.labelKey)}
                      </th>
                    ),
                  )}
                </tr>
                <tr>
                  {table.columns.map((column, index) =>
                    inGroup(index) ? (
                      <th key={index} id={columnId(index)} scope="col">
                        {text(column.labelKey)}
                      </th>
                    ) : null,
                  )}
                </tr>
              </>
            ) : (
              <tr>
                {table.columns.map((column, index) => (
                  <th key={index} id={columnId(index)} scope="col">
                    {text(column.labelKey)}
                  </th>
                ))}
              </tr>
            )}
            <tr className="decl-numbers">
              {table.columns.map((column, index) => (
                <td key={index}>{column.number}</td>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => {
              let columnIndex = 0;
              return (
                <tr key={row.id} className={row.variant === 'total' ? 'is-total' : undefined}>
                  {row.cells.map((cell, cellIndex) => {
                    const rendered = renderCell(cell, `${row.id}-${cellIndex}`, columnIndex);
                    columnIndex += cell.kind === 'label' ? cell.span : 1;
                    return rendered;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {failedIds.length > 0 ? (
        <p className="copy-failed" role="status">
          {m.results.copyFailed}
        </p>
      ) : null}
      {table.footnoteKeys.map((key) => (
        <p key={key} className="decl-footnote">
          {format(text(key), { year: config.taxYear })}
        </p>
      ))}
    </div>
  );
}
