import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageContextProvider } from '../contexts/language/LanguageContextProvider';
import * as frame from '../lib/frame';
import { Root } from './Root';

function renderRoot() {
  render(
    <LanguageContextProvider initialLang="en">
      <Root>
        <button type="button">Page button</button>
      </Root>
    </LanguageContextProvider>,
  );
}

describe('Root', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the page when it is not framed', () => {
    renderRoot();
    expect(screen.getByRole('button', { name: 'Page button' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows only a link to the page itself when it is framed', () => {
    vi.spyOn(frame, 'isFramed').mockReturnValue(true);
    renderRoot();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link').getAttribute('href')).toBe(window.location.href);
    expect(screen.getByRole('link').getAttribute('target')).toBe('_blank');
  });
});
