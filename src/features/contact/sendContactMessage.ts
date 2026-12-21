import type {
  ContactErrorCode,
  ContactRequest,
  ContactResponse,
} from '../../../workers/contact/src/contract';
import { CONTACT_API_URL } from '../../lib/links';

/**
 * Why sending failed, as the page explains it: the Worker's own reasons, plus two that happen before it answers.
 * `offline`: the device has no network. `unreachable`: the device is online but the Worker did not answer (not
 * deployed, DNS, blocked by an extension or a network filter).
 */
export type SendFailure = ContactErrorCode | 'offline' | 'unreachable';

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
    // fetch gives the same TypeError for every network failure; navigator.onLine tells "no network" apart.
    return navigator.onLine ? 'unreachable' : 'offline';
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
