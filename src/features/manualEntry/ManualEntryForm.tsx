import { type FormEvent, type ReactNode } from 'react';
import type { ManualKind } from '../../brokers/manual';
import { CountryPicker } from '../../components/CountryPicker';
import { useLanguageContext } from '../../contexts/language/useLanguageContext';
import { PAYOUT_TOOLS } from '../../core/events';
import type { bg } from '../../i18n/bg';
import { manualCurrencies } from '../../rates/currencies';
import type { ManualEntryForm as FormState, ManualField } from './useManualEntryForm';

const kinds: readonly ManualKind[] = ['lot', 'sale', 'dividend', 'split', 'payout'];
const instrumentKinds = ['share', 'etf', 'fund', 'crypto'] as const;
const amountFields: Record<ManualKind, readonly ManualField[]> = {
  lot: ['quantity', 'totalCost'],
  sale: ['quantity', 'proceeds'],
  dividend: ['gross', 'taxWithheld'],
  split: ['from', 'to'],
  payout: ['amount', 'taxWithheld'],
};

/** The labels a payout has of its own: they say which day, which amount and what to enter without a tax. */
const payoutLabels = { date: 'payoutDate', amount: 'payoutAmount', taxWithheld: 'payoutTax' } as const;

type ControlProps = {
  id: string;
  value: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
};

/** The dictionary key of a field's label (the two numbers of a split are `from` and `to` in the entry). */
const labelKeyOf = (field: ManualField): keyof (typeof bg)['manualEntry']['fields'] =>
  field === 'from'
    ? 'splitFrom'
    : field === 'to'
      ? 'splitTo'
      : (field as keyof (typeof bg)['manualEntry']['fields']);

const inputId = (field: string): string => `manual-${field}`;
const errorId = (field: string): string => `manual-${field}-error`;

/** The kind switch and the fields of one manual entry; validation happens in the hook. */
export function ManualEntryForm({ form }: { form: FormState }) {
  const { m } = useLanguageContext();
  const { draft, errors, editingId } = form;
  const t = m.manualEntry;
  const payout = draft.kind === 'payout';
  // A split and a payout have no security, so none of its fields.
  const security = draft.kind !== 'split' && !payout;
  const crypto = draft.instrumentKind === 'crypto' && security;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const firstError = form.submit();
    if (firstError !== null) document.getElementById(inputId(firstError))?.focus();
  };

  /** Label, the control and the inline error, linked with aria-describedby. Called as a function, not as a component. */
  const withField = (field: ManualField, control: (common: ControlProps) => ReactNode): ReactNode => {
    const errorKey = errors[field];
    const common: ControlProps = {
      id: inputId(field),
      value: draft[field] ?? '',
      'aria-invalid': errorKey !== undefined ? true : undefined,
      'aria-describedby': errorKey !== undefined ? errorId(field) : undefined,
    };
    return (
      <div className="manual-field" key={field}>
        <label htmlFor={inputId(field)}>
          {
            t.fields[
              payout && field in payoutLabels
                ? payoutLabels[field as keyof typeof payoutLabels]
                : labelKeyOf(field)
            ]
          }
        </label>
        {control(common)}
        {errorKey !== undefined ? (
          <p id={errorId(field)} className="manual-field-error">
            {t.errors[errorKey]}
          </p>
        ) : null}
      </div>
    );
  };

  const text = (field: ManualField, extra: { inputMode?: 'decimal' } = {}) =>
    withField(field, (common) => (
      <input
        {...common}
        type="text"
        className="manual-input"
        autoComplete="off"
        inputMode={extra.inputMode}
        onChange={(event) => form.setField(field, event.target.value)}
      />
    ));

  return (
    <form className="manual-form" noValidate onSubmit={onSubmit}>
      <div className="manual-kinds" role="group" aria-label={t.kindSwitchLabel}>
        {kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            className="manual-kind"
            aria-pressed={draft.kind === kind}
            disabled={editingId !== null && draft.kind !== kind}
            onClick={() => form.setKind(kind)}
          >
            {t.kinds[kind]}
          </button>
        ))}
      </div>

      <div className="manual-grid">
        {payout
          ? withField('tool', (common) => (
              <select
                {...common}
                className="manual-input"
                onChange={(event) => form.setField('tool', event.target.value)}
              >
                <option value="">{t.chooseTool}</option>
                {PAYOUT_TOOLS.map((tool) => (
                  <option key={tool} value={tool}>
                    {m.payoutTools[tool]}
                  </option>
                ))}
              </select>
            ))
          : text('label')}
        {security ? (
          <>
            {text('name')}
            {crypto ? null : text('isin')}
            {crypto
              ? null
              : withField('country', (common) => (
                  <CountryPicker
                    id={common.id}
                    value={common.value}
                    invalid={common['aria-invalid'] === true}
                    describedBy={common['aria-describedby']}
                    onChange={(code) => form.setField('country', code)}
                  />
                ))}
            {withField('instrumentKind', (common) => (
              <select
                {...common}
                className="manual-input"
                onChange={(event) => form.setField('instrumentKind', event.target.value)}
              >
                {instrumentKinds
                  .filter((kind) => kind !== 'crypto' || draft.kind !== 'dividend')
                  .map((kind) => (
                    <option key={kind} value={kind}>
                      {t.instrumentKinds[kind]}
                    </option>
                  ))}
              </select>
            ))}
          </>
        ) : null}
        {withField('date', (common) => (
          <input
            {...common}
            type="date"
            className="manual-input"
            onChange={(event) => form.setField('date', event.target.value)}
          />
        ))}
        {draft.kind === 'split' ? null : (
          <>
            {withField('currency', (common) => (
              <select
                {...common}
                className="manual-input"
                onChange={(event) => form.setField('currency', event.target.value)}
              >
                <option value="">{t.chooseCurrency}</option>
                {manualCurrencies.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            ))}
          </>
        )}
        {amountFields[draft.kind].map((field) => text(field, { inputMode: 'decimal' }))}
      </div>

      {draft.kind === 'lot' && crypto ? <p className="manual-hint">{t.cryptoHint}</p> : null}
      {draft.kind === 'lot' && !crypto ? <p className="manual-hint">{t.vmwareHint}</p> : null}
      {draft.kind === 'split' ? <p className="manual-hint">{t.splitHint}</p> : null}
      {payout ? <p className="manual-hint">{t.payoutHint}</p> : null}

      <div className="manual-actions">
        <button type="submit" className="button button-primary">
          {editingId === null ? t.add : t.save}
        </button>
        {editingId !== null ? (
          <button type="button" className="button button-secondary" onClick={form.cancelEdit}>
            {t.cancel}
          </button>
        ) : null}
      </div>
    </form>
  );
}
