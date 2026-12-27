import type { ManualEntry } from '../../brokers/manual';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { formatDate } from '../../lib/formatDate';
import { formatQuantity } from '../../lib/formatNumber';
import type { ManualEntryForm } from './useManualEntryForm';

interface Cells {
  quantity: string;
  amount: string;
  tax: string;
}

function cellsOf(entry: ManualEntry): Cells {
  switch (entry.kind) {
    case 'lot':
      return { quantity: entry.quantity, amount: entry.totalCost, tax: '' };
    case 'sale':
      return { quantity: entry.quantity, amount: entry.proceeds, tax: '' };
    case 'dividend':
      return { quantity: '', amount: entry.gross, tax: entry.taxWithheld };
    case 'split':
      return { quantity: '', amount: '', tax: '' }; // the ratio is shown instead of a quantity
    case 'payout':
      return { quantity: '', amount: entry.amount, tax: entry.taxWithheld };
  }
}

/** The entered records, in the order the engine sees them (the number is the "entry n" of the explanations). */
export function ManualEntryTable({ form }: { form: ManualEntryForm }) {
  const { lang, m } = useLanguageContext();
  const t = m.manualEntry;
  const ratioOf = (entry: ManualEntry): string =>
    entry.kind === 'split' ? `${formatQuantity(entry.from, lang)} → ${formatQuantity(entry.to, lang)}` : '';
  const show = (value: string): string => (value === '' ? '' : formatQuantity(value, lang));
  // A payout has no ticker: its tool names it.
  const nameOf = (entry: ManualEntry): string =>
    entry.kind === 'payout' ? m.payoutTools[entry.tool] : entry.label;
  const nameLabelOf = (entry: ManualEntry): string =>
    entry.kind === 'payout' ? t.fields.tool : t.fields.label;
  const onlyPayouts = form.entries.every((entry) => entry.kind === 'payout');

  if (form.entries.length === 0) return <p className="manual-empty">{t.empty}</p>;

  return (
    <div className="manual-table-wrap">
      <table className="manual-table">
        <caption className="visually-hidden">{t.table.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.table.number}</th>
            <th scope="col">{t.table.type}</th>
            <th scope="col">{onlyPayouts ? t.fields.tool : t.fields.label}</th>
            <th scope="col">{t.fields.date}</th>
            <th scope="col">{t.fields.quantity}</th>
            <th scope="col">{t.table.amount}</th>
            <th scope="col">{t.fields.taxWithheld}</th>
            <th scope="col">{t.fields.currency}</th>
            <th scope="col">
              <span className="visually-hidden">{t.table.actions}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {form.entries.map((entry, index) => {
            const cells = cellsOf(entry);
            return (
              <tr key={entry.id} className={entry.id === form.editingId ? 'is-editing' : undefined}>
                <td data-label={t.table.number}>{index + 1}</td>
                <td data-label={t.table.type}>{t.kinds[entry.kind]}</td>
                <td data-label={nameLabelOf(entry)} className="manual-cell-label">
                  {nameOf(entry)}
                </td>
                <td data-label={t.fields.date}>{formatDate(entry.date)}</td>
                <td data-label={t.fields.quantity} className="manual-cell-number">
                  {entry.kind === 'split' ? ratioOf(entry) : show(cells.quantity)}
                </td>
                <td data-label={t.table.amount} className="manual-cell-number">
                  {show(cells.amount)}
                </td>
                <td data-label={t.fields.taxWithheld} className="manual-cell-number">
                  {show(cells.tax)}
                </td>
                <td data-label={t.fields.currency}>{entry.kind === 'split' ? '' : entry.currency}</td>
                <td className="manual-cell-actions-cell">
                  <div className="manual-cell-actions">
                    <button type="button" className="manual-row-button" onClick={() => form.startEdit(entry)}>
                      {t.edit}
                      <span className="visually-hidden">
                        {' '}
                        {nameOf(entry)} #{index + 1}
                      </span>
                    </button>
                    <button type="button" className="manual-row-button" onClick={() => form.remove(entry.id)}>
                      {t.remove}
                      <span className="visually-hidden">
                        {' '}
                        {nameOf(entry)} #{index + 1}
                      </span>
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
