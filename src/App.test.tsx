import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { bg } from './i18n/bg';
import { en } from './i18n/en';
import { I18nProvider } from './i18n/I18nProvider';

describe('App', () => {
  it('renders the Bulgarian landing page by default', () => {
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    );

    expect(screen.getByRole('heading', { level: 1, name: bg.home.title })).toBeInTheDocument();
    expect(screen.getByText(bg.app.privacyBadge)).toBeInTheDocument();
    expect(screen.getByText('Данъчна година 2026 · България')).toBeInTheDocument();
  });

  it('switches to English when EN is clicked', async () => {
    const user = userEvent.setup();
    render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'EN' }));

    expect(screen.getByRole('heading', { level: 1, name: en.home.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.lang).toBe('en');
  });

  it('throws when rendered without the provider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<App />)).toThrow('useI18n must be used inside I18nProvider');
    consoleError.mockRestore();
  });
});
