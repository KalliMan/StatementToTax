import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LanguageContextProvider } from '../contexts/language/LanguageContextProvider';
import { bg } from '../i18n/bg';
import { countryName } from '../lib/countries';
import { CountryPicker } from './CountryPicker';

function Harness({ initial = '', onPick }: { initial?: string; onPick?: (code: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <LanguageContextProvider>
      <label htmlFor="c">Държава</label>
      <CountryPicker
        id="c"
        value={value}
        onChange={(code) => {
          setValue(code);
          onPick?.(code);
        }}
      />
      <output data-testid="value">{value}</output>
    </LanguageContextProvider>
  );
}

const input = () => screen.getByRole('combobox', { name: 'Държава' });
const chosen = () => screen.getByTestId('value').textContent;

describe('CountryPicker', () => {
  it('picks Germany when "germ" is typed and Enter is pressed', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.type(input(), 'germ');
    await user.keyboard('{Enter}');
    expect(chosen()).toBe('DE');
    expect(input()).toHaveValue(countryName('DE', 'bg'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('finds Germany by its Bulgarian name and by its ISO code', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.type(input(), 'герм');
    expect(within(screen.getByRole('listbox')).getByRole('option', { name: 'Германия' })).toBeInTheDocument();
    await user.clear(input());
    await user.type(input(), 'DE');
    expect(within(screen.getByRole('listbox')).getAllByRole('option')[0]).toHaveTextContent('Германия');
  });

  it('moves with the arrow keys and picks with Enter', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(chosen()).toBe('IE'); // the second of the common countries
  });

  it('restores the previous value on Escape', async () => {
    const user = userEvent.setup();
    render(<Harness initial="FR" />);
    expect(input()).toHaveValue(countryName('FR', 'bg'));
    await user.click(input());
    await user.clear(input());
    await user.type(input(), 'germ');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input()).toHaveValue(countryName('FR', 'bg'));
    expect(chosen()).toBe('FR');
  });

  it('restores the shown name when focus leaves without a pick', async () => {
    const user = userEvent.setup();
    render(<Harness initial="FR" />);
    await user.click(input());
    await user.clear(input());
    await user.type(input(), 'germ');
    await user.tab();
    expect(input()).toHaveValue(countryName('FR', 'bg'));
    expect(chosen()).toBe('FR');
  });

  it('shows the common group first when the query is empty', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    const groups = within(screen.getByRole('listbox')).getAllByRole('group');
    expect(groups).toHaveLength(2);
    expect(within(groups[0]!).getByText(bg.countries.common)).toBeInTheDocument();
    expect(within(groups[0]!).getAllByRole('option')).toHaveLength(10);
    expect(within(groups[1]!).getByText(bg.countries.all)).toBeInTheDocument();
    expect(within(groups[1]!).getAllByRole('option').length).toBeGreaterThan(200);
  });

  it('picks with a click and clears with the clear button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.click(within(screen.getByRole('listbox')).getAllByRole('option', { name: 'Ирландия' })[0]!);
    expect(chosen()).toBe('IE');
    await user.click(screen.getByRole('button', { name: bg.countries.clear }));
    expect(chosen()).toBe('');
    expect(input()).toHaveValue('');
    expect(screen.queryByRole('button', { name: bg.countries.clear })).not.toBeInTheDocument();
  });

  it('says so when nothing matches, and Enter picks nothing', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(input());
    await user.type(input(), 'zzzzqq');
    expect(screen.getByText(bg.countries.noMatch)).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(chosen()).toBe('');
  });

  it('exposes the combobox state to assistive technology', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    await user.click(input());
    expect(input()).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{ArrowDown}');
    const active = input().getAttribute('aria-activedescendant');
    expect(active).toBeTruthy();
    expect(document.getElementById(active!)).toHaveAttribute('role', 'option');
  });
});
