// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { ContactRequest } from './contract';
import { handleRequest, type HandlerDeps } from './handler';

const env = { ALLOWED_ORIGINS: 'https://statementtotax.com, http://localhost:5173' };
const URL_ = 'https://api.statementtotax.com/contact';
const message: ContactRequest = {
  name: '',
  email: 'ivan@example.com',
  message: 'Въпрос за Приложение 8.',
  lang: 'bg',
  website: '',
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(URL_, {
    method: 'POST',
    headers: { Origin: 'https://statementtotax.com', 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function deps(overrides: Partial<HandlerDeps> = {}): HandlerDeps & { send: ReturnType<typeof vi.fn> } {
  return { send: vi.fn(async () => {}), allow: async () => true, ...overrides } as never;
}

describe('handleRequest', () => {
  it('sends a valid message and answers ok with CORS for the site', async () => {
    const d = deps();
    const response = await handleRequest(post(message), env, d);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://statementtotax.com');
    expect(d.send).toHaveBeenCalledWith(message);
  });

  it('answers the preflight for an allowed origin', async () => {
    const request = new Request(URL_, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } });
    const response = await handleRequest(request, env, deps());
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  });

  it('refuses other origins and requests without one', async () => {
    const d = deps();
    expect((await handleRequest(post(message, { Origin: 'https://evil.example' }), env, d)).status).toBe(403);
    const noOrigin = new Request(URL_, { method: 'POST', body: JSON.stringify(message) });
    expect((await handleRequest(noOrigin, env, d)).status).toBe(403);
    expect(d.send).not.toHaveBeenCalled();
  });

  it('refuses invalid JSON, a wrong shape and invalid fields', async () => {
    const d = deps();
    for (const body of ['{', { ...message, lang: 'de' }, { ...message, message: 'кратко' }]) {
      const response = await handleRequest(post(body), env, d);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ ok: false, error: 'invalid' });
    }
    expect(d.send).not.toHaveBeenCalled();
  });

  it('refuses a body over 16 KB without sending', async () => {
    const d = deps();
    const response = await handleRequest(post({ ...message, message: 'x'.repeat(20_000) }), env, d);
    expect(response.status).toBe(413);
    expect(d.send).not.toHaveBeenCalled();
  });

  it('pretends to accept a filled honeypot but sends nothing', async () => {
    const d = deps();
    const response = await handleRequest(post({ ...message, website: 'http://spam.example' }), env, d);
    expect(response.status).toBe(200);
    expect(d.send).not.toHaveBeenCalled();
  });

  it('answers 429 when the rate limit is reached', async () => {
    const d = deps({ allow: async () => false });
    const response = await handleRequest(post(message), env, d);
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ ok: false, error: 'rate-limited' });
    expect(d.send).not.toHaveBeenCalled();
  });

  it('answers 502 without logging the message when sending fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const d = deps({ send: vi.fn(async () => Promise.reject(new Error('E_DELIVERY'))) });
    const response = await handleRequest(post(message), env, d);
    expect(response.status).toBe(502);
    expect(JSON.stringify(log.mock.calls)).not.toContain(message.message);
    expect(JSON.stringify(log.mock.calls)).not.toContain(message.email);
    log.mockRestore();
  });

  it('answers 404 on any other path', async () => {
    const request = new Request('https://api.statementtotax.com/other', { method: 'POST' });
    expect((await handleRequest(request, env, deps())).status).toBe(404);
  });
});
