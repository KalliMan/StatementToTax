// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ContactRequest } from './contract';
import { base64Lines, buildMime, encodedWord } from './mime';

const request: ContactRequest = {
  name: 'Иван Петров',
  email: 'ivan@example.com',
  message: 'Здравейте,\nимам въпрос за курса на БНБ.',
  lang: 'bg',
  website: '',
};
const addresses = { from: 'formular@statementtotax.com', to: 'inbox@example.com' };
const date = new Date(Date.UTC(2026, 11, 21, 10, 0, 0));

function fromBase64(text: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
}

function decodeBody(mime: string): string {
  const body = mime.split('\r\n\r\n')[1] ?? '';
  return fromBase64(body.replace(/\r\n/g, ''));
}

describe('buildMime', () => {
  it('builds a plain-text UTF-8 message with the sender as Reply-To', () => {
    const mime = buildMime(request, addresses, 'id-1@statementtotax.com', date);
    const headers = mime.split('\r\n\r\n')[0]!.split('\r\n');

    expect(headers).toContain('To: <inbox@example.com>');
    expect(headers).toContain('Reply-To: <ivan@example.com>');
    expect(headers).toContain('Message-ID: <id-1@statementtotax.com>');
    expect(headers).toContain('Date: Mon, 21 Dec 2026 10:00:00 GMT');
    expect(headers).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(headers).toContain(`Subject: ${encodedWord('StatementToTax: съобщение от Иван Петров')}`);
    expect(headers.find((h) => h.startsWith('From: '))).toMatch(/<formular@statementtotax\.com>$/);

    const body = decodeBody(mime);
    expect(body).toContain('Имейл за отговор: ivan@example.com');
    expect(body).toContain('имам въпрос за курса на БНБ.');
  });

  it('leaves out Reply-To when no email was given', () => {
    const mime = buildMime({ ...request, email: '', name: '' }, addresses, 'id-2@x', date);
    expect(mime).not.toContain('Reply-To');
    expect(mime).toContain(`Subject: ${encodedWord('StatementToTax: съобщение от формуляра')}`);
  });

  it('never lets the name start a new header line', () => {
    const mime = buildMime({ ...request, name: 'Иван\r\nBcc: x@example.com' }, addresses, 'id-3@x', date);
    expect(mime.split('\r\n\r\n')[0]).not.toMatch(/^Bcc:/m);
  });
});

describe('base64Lines', () => {
  it('wraps at 76 characters and round-trips UTF-8', () => {
    const text = 'Кирилица '.repeat(40);
    const lines = base64Lines(text).split('\r\n');
    expect(lines.every((line) => line.length <= 76)).toBe(true);
    expect(fromBase64(lines.join(''))).toBe(text);
  });
});
