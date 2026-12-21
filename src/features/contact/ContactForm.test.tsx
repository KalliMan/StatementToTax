import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContactPage } from '../../app/ContactPage';
import { LanguageContextProvider } from '../../contexts/language/LanguageContextProvider';
import { bg } from '../../i18n/bg';
import { en } from '../../i18n/en';

function renderPage() {
  return render(
    <LanguageContextProvider>
      <ContactPage />
    </LanguageContextProvider>,
  );
}

function mockFetch(response: unknown, status = 200) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(response), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const MESSAGE = 'Имам въпрос за курса на БНБ в събота.';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ContactPage', () => {
  it('sends only the typed text to the contact Worker and thanks the user', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({ ok: true });
    renderPage();

    await user.type(screen.getByLabelText(/^Име \(/), 'Иван');
    await user.type(screen.getByLabelText(/^Имейл за отговор/), ' ivan@example.com ');
    await user.type(screen.getByLabelText(bg.contact.messageLabel), MESSAGE);
    await user.click(screen.getByRole('button', { name: bg.contact.submit }));

    expect(await screen.findByRole('heading', { name: bg.contact.sentTitle })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.statementtotax.com/contact');
    expect(init.credentials).toBe('omit');
    expect(JSON.parse(init.body as string)).toEqual({
      name: 'Иван',
      email: 'ivan@example.com',
      message: MESSAGE,
      lang: 'bg',
      website: '',
    });

    await user.click(screen.getByRole('button', { name: bg.contact.sendAnother }));
    expect(screen.getByLabelText(bg.contact.messageLabel)).toHaveValue('');
  });

  it('does not send while a field has a problem, and says which', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({ ok: true });
    renderPage();

    await user.type(screen.getByLabelText(/^Имейл за отговор/), 'ivan@');
    await user.click(screen.getByRole('button', { name: bg.contact.submit }));

    expect(screen.getByText(bg.contact.fieldProblems.required)).toBeInTheDocument();
    expect(screen.getByText(bg.contact.fieldProblems['not-an-email'])).toBeInTheDocument();
    expect(screen.getByLabelText(bg.contact.messageLabel)).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [false, bg.contact.sendErrors.offline],
    [true, bg.contact.sendErrors.unreachable],
  ])(
    'keeps the text when fetch fails (online: %s) and says whether the network or the server is missing',
    async (online, text) => {
      const user = userEvent.setup();
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
      );
      renderPage();

      await user.type(screen.getByLabelText(bg.contact.messageLabel), MESSAGE);
      await user.click(screen.getByRole('button', { name: bg.contact.submit }));

      expect(await screen.findByRole('alert')).toHaveTextContent(text);
      expect(screen.getByLabelText(bg.contact.messageLabel)).toHaveValue(MESSAGE);
    },
  );

  it("shows the Worker's reason when it refuses the message", async () => {
    const user = userEvent.setup();
    mockFetch({ ok: false, error: 'rate-limited' }, 429);
    renderPage();

    await user.type(screen.getByLabelText(bg.contact.messageLabel), MESSAGE);
    await user.click(screen.getByRole('button', { name: bg.contact.submit }));

    expect(await screen.findByRole('alert')).toHaveTextContent(bg.contact.sendErrors['rate-limited']);
  });

  it('has no file field, warns not to paste statement data, and offers the email address', () => {
    const { container } = renderPage();

    expect(container.querySelector('input[type="file"]')).toBeNull();
    expect(screen.getByText(bg.contact.noFilesWarning)).toBeInTheDocument();
    const mail = screen.getByRole('link', { name: 'contact@statementtotax.com' });
    expect(mail.getAttribute('href')).toMatch(/^mailto:contact@statementtotax\.com\?/);
  });

  it('switches to English and sends lang "en"', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({ ok: true });
    renderPage();

    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getByRole('heading', { level: 1, name: en.contact.pageTitle })).toBeInTheDocument();
    await user.type(screen.getByLabelText(en.contact.messageLabel), 'A question about Appendix 8.');
    await user.click(screen.getByRole('button', { name: en.contact.submit }));

    await screen.findByRole('heading', { name: en.contact.sentTitle });
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string).lang).toBe('en');
  });
});
