import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLanguageContext } from '../contexts/language/useLanguageContext';
import { countryName, countryOptionGroups, searchCountries, type CountryOption } from '../lib/countries';
import './countryPicker.css';

interface CountryPickerProps {
  id: string;
  value: string;
  onChange: (code: string) => void;
  ariaLabel?: string;
  invalid?: boolean;
  describedBy?: string;
}

interface ListItem extends CountryOption {
  group: 'common' | 'all' | 'found';
}

/** A searchable country list: an ARIA combobox (input plus listbox), no library. */
export function CountryPicker({ id, value, onChange, ariaLabel, invalid, describedBy }: CountryPickerProps) {
  const { lang, m } = useLanguageContext();
  const [open, setOpen] = useState(false);
  // null: the user is not typing, so the input shows the chosen country.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const groups = useMemo(() => countryOptionGroups(lang), [lang]);
  const searching = query !== null && query.trim() !== '';
  const items: ListItem[] = useMemo(
    () =>
      searching
        ? searchCountries(query, lang).map((country) => ({ ...country, group: 'found' as const }))
        : [
            ...groups.common.map((country) => ({ ...country, group: 'common' as const })),
            ...groups.all.map((country) => ({ ...country, group: 'all' as const })),
          ],
    [searching, query, lang, groups],
  );

  const listId = `${id}-list`;
  const optionId = (item: ListItem) => `${id}-option-${item.group}-${item.code}`;
  const activeItem = open ? items[active] : undefined;

  const activeId = activeItem ? optionId(activeItem) : undefined;
  useEffect(() => {
    if (activeId !== undefined) document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId]);

  const close = () => {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  };

  const pick = (code: string) => {
    onChange(code);
    close();
  };

  const onType = (text: string) => {
    setQuery(text);
    setOpen(true);
    setActive(text.trim() === '' ? -1 : 0);
  };

  const move = (step: 1 | -1) => {
    if (!open) {
      setOpen(true);
      setActive(step === 1 ? 0 : items.length - 1);
      return;
    }
    if (items.length === 0) return;
    setActive((current) =>
      current < 0 ? (step === 1 ? 0 : items.length - 1) : (current + step + items.length) % items.length,
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Enter') {
      if (open) {
        event.preventDefault(); // never submits a form while the list is open
        if (activeItem !== undefined) pick(activeItem.code);
      }
    } else if (event.key === 'Escape') {
      if (open || query !== null) {
        event.preventDefault();
        close();
      }
    } else if (event.key === 'Tab') {
      close();
    }
  };

  const shown = query ?? (value === '' ? '' : countryName(value, lang));

  const renderOption = (item: ListItem, index: number) => (
    <div
      key={optionId(item)}
      id={optionId(item)}
      role="option"
      aria-selected={item.code === value}
      className={`country-picker-option${index === active ? ' is-active' : ''}${item.code === value ? ' is-selected' : ''}`}
      onMouseDown={(event) => event.preventDefault()} // keep the focus in the input
      onClick={() => pick(item.code)}
    >
      {item.name}
    </div>
  );

  const groupLabelId = (group: string) => `${id}-group-${group}`;

  return (
    <div className="country-picker">
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        className="country-picker-input"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder={m.check.chooseCountry}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        value={shown}
        onChange={(event) => onType(event.target.value)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onKeyDown={onKeyDown}
      />
      {value !== '' ? (
        <button
          type="button"
          className="country-picker-clear"
          aria-label={m.countries.clear}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            pick('');
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      ) : null}
      {open ? (
        <div id={listId} role="listbox" aria-label={ariaLabel} className="country-picker-list">
          {items.length === 0 ? (
            <p className="country-picker-empty" role="presentation">
              {m.countries.noMatch}
            </p>
          ) : searching ? (
            items.map(renderOption)
          ) : (
            (['common', 'all'] as const).map((group) => (
              <div key={group} role="group" aria-labelledby={groupLabelId(group)}>
                <p id={groupLabelId(group)} className="country-picker-group" role="presentation">
                  {group === 'common' ? m.countries.common : m.countries.all}
                </p>
                {items.map((item, index) => (item.group === group ? renderOption(item, index) : null))}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
