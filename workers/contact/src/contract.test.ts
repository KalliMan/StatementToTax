// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { MAX_MESSAGE_LENGTH, isContactRequest, validateContactRequest } from './contract';

const valid = { name: 'Иван', email: 'ivan@example.com', message: 'Въпрос за Приложение 8.' };

describe('validateContactRequest', () => {
  it('accepts a message with or without a name and an email', () => {
    expect(validateContactRequest(valid)).toEqual({});
    expect(validateContactRequest({ name: '', email: '', message: valid.message })).toEqual({});
  });

  it('requires a message of 10 to 4000 characters', () => {
    expect(validateContactRequest({ ...valid, message: '   ' })).toEqual({ message: 'required' });
    expect(validateContactRequest({ ...valid, message: 'Здравей' })).toEqual({ message: 'too-short' });
    expect(validateContactRequest({ ...valid, message: 'а'.repeat(MAX_MESSAGE_LENGTH) })).toEqual({});
    expect(validateContactRequest({ ...valid, message: 'а'.repeat(MAX_MESSAGE_LENGTH + 1) })).toEqual({
      message: 'too-long',
    });
  });

  it('refuses an email that is not an address or could add a mail header', () => {
    for (const email of ['ivan', 'ivan@example', 'a b@example.com', 'a@example.com>, b@example.com']) {
      expect(validateContactRequest({ ...valid, email })).toEqual({ email: 'not-an-email' });
    }
  });

  it('refuses a line break in the name', () => {
    expect(validateContactRequest({ ...valid, name: 'Иван\r\nBcc: x@example.com' })).toEqual({
      name: 'line-break',
    });
  });
});

describe('isContactRequest', () => {
  it('checks the shape', () => {
    expect(isContactRequest({ ...valid, lang: 'bg', website: '' })).toBe(true);
    expect(isContactRequest({ ...valid, lang: 'de', website: '' })).toBe(false);
    expect(isContactRequest({ ...valid, lang: 'bg' })).toBe(false);
    expect(isContactRequest(null)).toBe(false);
  });
});
