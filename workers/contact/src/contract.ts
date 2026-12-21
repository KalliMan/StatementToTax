// The contract between the contact page (src/features/contact/) and the contact Worker (workers/contact/).
// Pure TypeScript with no imports, so both the browser bundle and the Worker can use it.
// See docs/plans/step-16-contact-form.md.

/** Longest message the form accepts, in characters. A few paragraphs; enough for a question, too short for a file. */
export const MAX_MESSAGE_LENGTH = 4000;
/** Shortest message the form accepts, in characters (after trimming). */
export const MIN_MESSAGE_LENGTH = 10;
export const MAX_NAME_LENGTH = 100;
export const MAX_EMAIL_LENGTH = 200;
/** Largest request body the Worker reads, in bytes. Cyrillic is 2 bytes per character in UTF-8, so 4000 characters fit. */
export const MAX_BODY_BYTES = 16 * 1024;

/** What the page sends, as JSON. `website` is a honeypot: hidden from people, so only bots fill it. */
export interface ContactRequest {
  name: string;
  email: string;
  message: string;
  lang: 'bg' | 'en';
  website: string;
}

/** Why a message was refused. The page shows its own text for each. */
export type ContactErrorCode = 'invalid' | 'too-large' | 'forbidden' | 'rate-limited' | 'server';

export type ContactResponse = { ok: true } | { ok: false; error: ContactErrorCode };

export type ContactField = 'name' | 'email' | 'message';
export type ContactFieldProblem = 'required' | 'too-short' | 'too-long' | 'not-an-email' | 'line-break';

/**
 * A deliberately loose address check: one @, a dot in the domain, and none of the characters that mean something
 * in a mail header (spaces, <>, commas, quotes...). The reply itself is the real check.
 */
const EMAIL_PATTERN = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]+$/;

/**
 * Checks a request. Returns the problem of each field that has one; an empty object means the request is valid.
 * The page runs this before sending and the Worker runs it again on what it receives.
 */
export function validateContactRequest(
  request: Pick<ContactRequest, ContactField>,
): Partial<Record<ContactField, ContactFieldProblem>> {
  const problems: Partial<Record<ContactField, ContactFieldProblem>> = {};
  const name = request.name.trim();
  const email = request.email.trim();
  const message = request.message.trim();

  if (name.length > MAX_NAME_LENGTH) problems.name = 'too-long';
  else if (/[\r\n]/.test(name)) problems.name = 'line-break';

  if (email.length > MAX_EMAIL_LENGTH) problems.email = 'too-long';
  else if (email !== '' && !EMAIL_PATTERN.test(email)) problems.email = 'not-an-email';

  if (message === '') problems.message = 'required';
  else if (message.length < MIN_MESSAGE_LENGTH) problems.message = 'too-short';
  else if (message.length > MAX_MESSAGE_LENGTH) problems.message = 'too-long';

  return problems;
}

/** Narrows unknown JSON to a ContactRequest (shape only; validateContactRequest checks the values). */
export function isContactRequest(value: unknown): value is ContactRequest {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.name === 'string' &&
    typeof v.email === 'string' &&
    typeof v.message === 'string' &&
    typeof v.website === 'string' &&
    (v.lang === 'bg' || v.lang === 'en')
  );
}
