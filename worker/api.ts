import { randomBytes } from 'crypto';
import { logRouteError, requireStore, validateCiphertextPayload } from '@/lib/api';
import { checkRateLimit, getIp, rateLimitResponse } from '@/lib/ratelimit';
import {
  createRequest, createSecret, destroySecret, getRequest, getSecretMetadata, revealSecret, submitToRequest,
  type ClosedReason,
} from '@/lib/store';
import { addHours, getBaseUrl, sanitizeNote } from '@/lib/utils';

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const TTL_HOURS = [1, 24, 168];
const ttl = (value: unknown) => (TTL_HOURS.includes(Number(value)) ? Number(value) : 24);

class BadRequest extends Error {}

async function readJson<T>(request: Request): Promise<Partial<T>> {
  try {
    const body = await request.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Partial<T>;
  } catch { /* fall through */ }
  throw new BadRequest('Request body must be a JSON object');
}

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

type SecretBody = {
  ciphertext: string; iv: string; note: string; ttlHours: number;
  passphraseRequired: boolean; passphraseSalt: string; passphraseVerifier: string;
};

// Shared by both creation paths: validated ciphertext plus optional passphrase proof.
function parseSecretBody(body: Partial<SecretBody>) {
  const payloadError = validateCiphertextPayload(body.ciphertext, body.iv);
  if (payloadError) throw new BadRequest(payloadError);
  const passphraseRequired = body.passphraseRequired === true;
  const passphraseSalt = str(body.passphraseSalt) ?? null;
  const passphraseVerifier = str(body.passphraseVerifier) ?? null;
  if (passphraseRequired && (!passphraseSalt || !passphraseVerifier)) {
    throw new BadRequest('passphrase proof is required');
  }
  return {
    ciphertext: body.ciphertext as string,
    iv: body.iv as string,
    note: sanitizeNote(str(body.note)),
    passphraseRequired,
    passphraseSalt,
    passphraseVerifier,
  };
}

function closedResponse(state: { state: 'missing' } | { state: 'closed'; reason: ClosedReason }) {
  if (state.state === 'missing') return json({ error: 'Secret not found' }, 404);
  if (state.reason === 'expired') return json({ error: 'Secret has expired' }, 410);
  return json({ error: 'Secret already opened or destroyed' }, 410);
}

type Handler = (request: Request, param: string) => Promise<Response>;

// Each handler: rate limit, store check, then the operation. Errors map to 400 or 500.
function route(name: string, limit: number, handler: Handler): Handler {
  return async (request, param) => {
    try {
      const configError = requireStore();
      if (configError) return configError;
      if (!(await checkRateLimit(`${name}:${getIp(request)}`, limit, 60_000))) return rateLimitResponse();
      return await handler(request, param);
    } catch (error) {
      if (error instanceof BadRequest) return json({ error: error.message }, 400);
      logRouteError(`${request.method} ${new URL(request.url).pathname}`, error);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

export const createSecretHandler = route('secrets', 10, async (request) => {
  const body = await readJson<SecretBody>(request);
  const secret = parseSecretBody(body);
  const destroyToken = randomBytes(32).toString('hex');
  const id = await createSecret({ ...secret, expiresAt: addHours(ttl(body.ttlHours)) }, destroyToken);
  return json({ url: `${getBaseUrl(request)}/secret/${id}`, id, destroyToken });
});

export const destroySecretHandler = route('destroy', 20, async (request, id) => {
  const body = await readJson<{ destroyToken: string }>(request);
  const destroyToken = str(body.destroyToken);
  if (!destroyToken) throw new BadRequest('destroyToken is required');
  const result = await destroySecret(id, destroyToken);
  switch (result.state) {
    case 'missing': return json({ error: 'Secret not found' }, 404);
    case 'closed': return json({ error: 'Secret already opened or destroyed' }, 410);
    case 'no_token': return json({ error: 'This secret cannot be destroyed via token' }, 409);
    case 'forbidden': return json({ error: 'Invalid destroy token' }, 403);
  }
  return json({ destroyed: true });
});

export const secretMetadataHandler = route('retrieve', 20, async (_request, id) => {
  const secret = await getSecretMetadata(id);
  if (secret.state !== 'active') return closedResponse(secret);
  return json({ passphraseRequired: secret.passphraseRequired, passphraseSalt: secret.passphraseSalt, note: secret.note });
});

// Passphrase guesses are capped per secret by the store's lockout; this limit only
// bounds how fast one client can hit the endpoint.
export const revealSecretHandler = route('reveal', 20, async (request, id) => {
  const body = await request.json().catch(() => ({})) as { passphraseVerifier?: unknown };
  const candidate = str(body?.passphraseVerifier);
  const verifier = candidate && candidate.length <= 128 ? candidate : null;
  const result = await revealSecret(id, verifier);
  switch (result.state) {
    case 'missing':
    case 'closed':
      return closedResponse(result);
    case 'locked':
      return json({ error: 'Too many incorrect passphrase attempts. This secret is locked.' }, 403);
    case 'proof_required':
      return json({ error: 'Passphrase proof is required' }, 400);
    case 'wrong':
      return json({
        error: result.remaining > 0
          ? `Incorrect passphrase. ${result.remaining} attempt${result.remaining === 1 ? '' : 's'} remaining.`
          : 'Incorrect passphrase. This secret is now locked.',
      }, 403);
  }
  return json({ ...result.payload, openedAt: new Date().toISOString() });
});

export const createRequestHandler = route('requests', 10, async (request) => {
  const body = await readJson<{ label: string; note: string; ttlHours: number }>(request);
  const label = str(body.label)?.trim();
  if (!label) throw new BadRequest('label is required');
  const token = await createRequest({ label: label.slice(0, 100), note: sanitizeNote(str(body.note)), expiresAt: addHours(ttl(body.ttlHours)) });
  return json({ requestUrl: `${getBaseUrl(request)}/request/${token}` });
});

// Replaces the server-rendered request page: the static page loads this on open.
export const requestMetadataHandler = route('request-info', 30, async (_request, token) => {
  const result = await getRequest(token);
  if (result.state === 'missing') return json({ error: 'Request not found' }, 404);
  if (result.state === 'closed') return json({ error: 'Request is closed' }, 410);
  return json({ state: result.state, label: result.label, note: result.note, expiresAt: result.expiresAt.toISOString() });
});

export const submitToRequestHandler = route('submit', 10, async (request, token) => {
  const secret = parseSecretBody(await readJson<SecretBody>(request));
  const result = await submitToRequest(token, secret);
  if (result.state === 'missing') return json({ error: 'Request not found' }, 404);
  if (result.state === 'closed') return json({ error: 'Request is closed' }, 410);
  return json({ revealUrl: `${getBaseUrl(request)}/secret/${result.id}` });
});
