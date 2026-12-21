import type {
  ContactErrorCode,
  ContactRequest,
  ContactResponse,
} from '../../../workers/contact/src/contract';
import { CONTACT_API_URL } from '../../lib/links';

/** Why sending failed, as the page explains it: the Worker's own reasons, plus no connection at all. */
export type SendFailure = ContactErrorCode | 'offline';

function isContactResponse(value: unknown): value is ContactResponse {
  return typeof value === 'object' && value !== null && typeof (value as { ok?: unknown }).ok === 'boolean';
}

/**
 * Posts one message to the contact Worker. Only the text of the form is sent: no files, no results, nothing from
 * the tool. Returns null when the message was accepted.
 */
export async function sendContactMessage(request: ContactRequest): Promise<SendFailure | null> {
  let response: Response;
  try {
    response = await fetch(CONTACT_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    return 'offline';
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return 'server';
  }
  if (!isContactResponse(body)) return 'server';
  return body.ok ? null : body.error;
}
