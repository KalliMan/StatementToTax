// Builds the email the Worker sends to the maintainer: a plain-text UTF-8 message in MIME form, which is what
// Cloudflare's EmailMessage expects. No dependencies, so it is easy to read and test.
import type { ContactRequest } from './contract';

export interface MailAddresses {
  /** Sender on the site's own domain, e.g. formular@statementtotax.com. */
  from: string;
  /** The maintainer's inbox (a verified Email Routing destination, set as a Worker secret). */
  to: string;
}

/** UTF-8 text as base64, split into lines of 76 characters as MIME requires. */
export function base64Lines(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return (btoa(binary).match(/.{1,76}/g) ?? []).join('\r\n');
}

/** A header value with non-ASCII text, encoded as RFC 2047 so mail clients show Cyrillic correctly. */
export function encodedWord(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

/** Removes anything that could start a new header line. The contract already refuses line breaks; this is a second guard. */
function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

/** The subject line: short, so the inbox shows who wrote. */
export function subjectFor(request: ContactRequest): string {
  const name = oneLine(request.name);
  return name === '' ? 'StatementToTax: съобщение от формуляра' : `StatementToTax: съобщение от ${name}`;
}

/** The plain-text body. Everything the person typed, and nothing else about them. */
export function bodyFor(request: ContactRequest): string {
  const lines = [
    `Име: ${oneLine(request.name) || '(не е посочено)'}`,
    `Имейл за отговор: ${oneLine(request.email) || '(не е посочен)'}`,
    `Език на страницата: ${request.lang}`,
    '',
    request.message.trim(),
    '',
    '--',
    'Изпратено от формуляра на statementtotax.com/kontakt/',
  ];
  return lines.join('\n');
}

/** The full MIME message. `messageId` and `date` are passed in so tests get the same output every time. */
export function buildMime(
  request: ContactRequest,
  addresses: MailAddresses,
  messageId: string,
  date: Date,
): string {
  const email = oneLine(request.email);
  const headers = [
    `From: ${encodedWord('StatementToTax формуляр')} <${addresses.from}>`,
    `To: <${addresses.to}>`,
    ...(email !== '' ? [`Reply-To: <${email}>`] : []),
    `Subject: ${encodedWord(subjectFor(request))}`,
    `Message-ID: <${messageId}>`,
    `Date: ${date.toUTCString()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];
  return `${headers.join('\r\n')}\r\n\r\n${base64Lines(bodyFor(request))}\r\n`;
}
