// The contact Worker's request handling, without the Cloudflare-only parts (those are in index.ts), so it can be
// tested in Node. See docs/plans/step-16-contact-form.md.
//
// What it does: takes one JSON message from the contact page, checks it, and emails it to the maintainer.
// What it never does: store the message, log its text, accept files, or answer any other site.
import {
  MAX_BODY_BYTES,
  isContactRequest,
  validateContactRequest,
  type ContactErrorCode,
  type ContactRequest,
  type ContactResponse,
} from './contract';

export interface HandlerEnv {
  /** Origins allowed to post, comma-separated, e.g. "https://statementtotax.com". */
  ALLOWED_ORIGINS: string;
}

export interface HandlerDeps {
  /** Sends the message as email. Throws when sending fails. */
  send(request: ContactRequest): Promise<void>;
  /** True when this client may send now. Keyed by the connecting IP; the IP itself is never stored or emailed. */
  allow(clientKey: string): Promise<boolean>;
}

function allowedOrigins(env: HandlerEnv): string[] {
  return env.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== '');
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body: ContactResponse, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(origin !== null ? corsHeaders(origin) : {}),
    },
  });
}

function fail(error: ContactErrorCode, status: number, origin: string | null): Response {
  return json({ ok: false, error }, status, origin);
}

/** Reads the body as text, refusing anything over MAX_BODY_BYTES without reading the rest. */
async function readLimited(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) return null;
  if (request.body === null) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function handleRequest(request: Request, env: HandlerEnv, deps: HandlerDeps): Promise<Response> {
  const origin = request.headers.get('Origin');
  const known = origin !== null && allowedOrigins(env).includes(origin) ? origin : null;
  const url = new URL(request.url);

  if (url.pathname !== '/contact') return new Response('Not found', { status: 404 });
  // Only the site's own pages may use this endpoint. A browser always sends Origin on a cross-site POST.
  if (known === null) return fail('forbidden', 403, null);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(known) });
  if (request.method !== 'POST') return fail('invalid', 405, known);
  if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json')) {
    return fail('invalid', 415, known);
  }

  const text = await readLimited(request);
  if (text === null) return fail('too-large', 413, known);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail('invalid', 400, known);
  }
  if (!isContactRequest(body)) return fail('invalid', 400, known);
  if (Object.keys(validateContactRequest(body)).length > 0) return fail('invalid', 400, known);

  // Honeypot filled: a bot. Answer as if it worked, so it does not learn to skip the field, and send nothing.
  if (body.website !== '') return json({ ok: true }, 200, known);

  if (!(await deps.allow(request.headers.get('CF-Connecting-IP') ?? 'unknown'))) {
    return fail('rate-limited', 429, known);
  }

  try {
    await deps.send(body);
  } catch (error) {
    // Log only that sending failed and why, never the message or the sender's details.
    console.error('contact: sending failed', error instanceof Error ? error.message : 'unknown error');
    return fail('server', 502, known);
  }
  return json({ ok: true }, 200, known);
}
