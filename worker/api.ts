import { randomBytes } from 'crypto';
import { logRouteError, requireStore, validateCiphertextPayload } from '@/lib/api';
import { checkRateLimit, getIp, rateLimitResponse, type RateLimiters } from '@/lib/ratelimit';
import {
  createRequest, createSecret, destroySecret, getRequest, getSecretMetadata, requestForOwner, revealSecret,
  secretStatus, submitSealedAnswer, submitToRequest, type ClosedReason,
} from '@/lib/store';
import { addHours, getBaseUrl, sanitizeNote } from '@/lib/utils';
import type { Env } from './env';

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

// Owner and destroy tokens: 32 random bytes, hex (destroy) or base64url (owner).
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;
const token = (value: unknown) => {
  const candidate = str(value);
  return candidate && TOKEN_RE.test(candidate) ? candidate : null;
};
// An uncompressed P-256 public key: 65 bytes, standard base64.
const EPK_RE = /^[A-Za-z0-9+/]{86}[AEIMQUYcgkosw048]=$/;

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

type Inner = (request: Request, param: string) => Promise<Response>;
export type Handler = (request: Request, param: string, env: Env) => Promise<Response>;

// Each handler: rate limit (requests per minute per client), store check, then the operation.
// The name keeps each endpoint's counter separate. Errors map to 400 or 500.
function route(name: string, perMinute: keyof RateLimiters, handler: Inner): Handler {
  return async (request, param, env) => {
    try {
      if (!(await checkRateLimit(env[perMinute], `${name}:${getIp(request)}`))) return rateLimitResponse();
      const configError = requireStore();
      if (configError) return configError;
      return await handler(request, param);
    } catch (error) {
      if (error instanceof BadRequest) return json({ error: error.message }, 400);
      logRouteError(`${request.method} ${new URL(request.url).pathname}`, error);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

export const createSecretHandler = route('secrets', 'RATE_LIMIT_10', async (request) => {
  const body = await readJson<SecretBody>(request);
  const secret = parseSecretBody(body);
  const destroyToken = randomBytes(32).toString('hex');
  const id = await createSecret({ ...secret, expiresAt: addHours(ttl(body.ttlHours)) }, destroyToken);
  return json({ url: `${getBaseUrl(request)}/secret/${id}`, id, destroyToken });
});

export const destroySecretHandler = route('destroy', 'RATE_LIMIT_20', async (request, id) => {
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

export const secretMetadataHandler = route('retrieve', 'RATE_LIMIT_20', async (_request, id) => {
  const secret = await getSecretMetadata(id);
  if (secret.state !== 'active') return closedResponse(secret);
  return json({ passphraseRequired: secret.passphraseRequired, passphraseSalt: secret.passphraseSalt, note: secret.note });
});

// Passphrase guesses are capped per secret by the store's lockout; this limit only
// bounds how fast one client can hit the endpoint.
export const revealSecretHandler = route('reveal', 'RATE_LIMIT_20', async (request, id) => {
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

// With an ownerToken the request is sealed: the answer comes back to the requester, who
// alone can fetch it (with that token) and decrypt it (with a key kept in their browser).
export const createRequestHandler = route('requests', 'RATE_LIMIT_10', async (request) => {
  const body = await readJson<{ label: string; note: string; ttlHours: number; ownerToken: string }>(request);
  const label = str(body.label)?.trim();
  if (!label) throw new BadRequest('label is required');
  const ownerToken = body.ownerToken === undefined ? null : token(body.ownerToken);
  if (body.ownerToken !== undefined && !ownerToken) throw new BadRequest('ownerToken is malformed');
  const requestToken = await createRequest({
    label: label.slice(0, 100), note: sanitizeNote(str(body.note)), expiresAt: addHours(ttl(body.ttlHours)), ownerToken,
  });
  return json({ requestUrl: `${getBaseUrl(request)}/request/${requestToken}`, token: requestToken });
});

// Replaces the server-rendered request page: the static page loads this on open.
export const requestMetadataHandler = route('request-info', 'RATE_LIMIT_30', async (_request, token) => {
  const result = await getRequest(token);
  if (result.state === 'missing') return json({ error: 'Request not found' }, 404);
  if (result.state === 'closed') return json({ error: 'Request is closed' }, 410);
  return json({
    state: result.state, label: result.label, note: result.note, expiresAt: result.expiresAt.toISOString(), sealed: result.sealed,
  });
});

export const submitToRequestHandler = route('submit', 'RATE_LIMIT_10', async (request, requestToken) => {
  const body = await readJson<SecretBody & { sealed: boolean; epk: string }>(request);
  if (body.sealed === true) {
    const payloadError = validateCiphertextPayload(body.ciphertext, body.iv);
    if (payloadError) throw new BadRequest(payloadError);
    const epk = str(body.epk);
    if (!epk || !EPK_RE.test(epk)) throw new BadRequest('epk must be a P-256 public key');
    const state = await submitSealedAnswer(requestToken, { ciphertext: body.ciphertext as string, iv: body.iv as string, epk });
    if (state === 'missing') return json({ error: 'Request not found' }, 404);
    if (state === 'closed') return json({ error: 'Request is closed' }, 410);
    if (state === 'not_sealed') throw new BadRequest('This request expects a link to send back');
    return json({ sent: true });
  }
  const secret = parseSecretBody(body);
  const result = await submitToRequest(requestToken, secret);
  if (result.state === 'missing') return json({ error: 'Request not found' }, 404);
  if (result.state === 'closed') return json({ error: 'Request is closed' }, 410);
  if (result.state === 'sealed') throw new BadRequest('This request link is incomplete: open the full link you were sent');
  return json({ revealUrl: `${getBaseUrl(request)}/secret/${result.id}` });
});

// The requester fetches the answer; it is deleted from the server as it is returned.
export const openAnswerHandler = route('answer', 'RATE_LIMIT_20', async (request, requestToken) => {
  const ownerToken = token((await readJson<{ ownerToken: string }>(request)).ownerToken);
  if (!ownerToken) throw new BadRequest('ownerToken is required');
  const result = await requestForOwner(requestToken, ownerToken, true);
  switch (result.state) {
    case 'missing': return json({ error: 'Request not found' }, 404);
    case 'closed': return json({ error: result.reason === 'opened' ? 'The answer was already opened' : 'Request has expired' }, 410);
    case 'forbidden': return json({ error: 'Only the person who made this request can open the answer' }, 403);
    case 'waiting': return json({ error: 'No answer yet' }, 409);
    case 'answered': return json({ error: 'No answer yet' }, 409); // not returned when opening
  }
  return json(result.answer);
});

const MAX_STATUS_ITEMS = 25;

type StatusBody = { secrets: { id: string; destroyToken: string }[]; requests: { token: string; ownerToken: string }[] };

// Read receipts. The browser keeps, for each link it made, the id and the owner's token, and
// asks what happened to them. Nothing here returns or consumes any secret.
export const statusHandler = route('status', 'RATE_LIMIT_30', async (request) => {
  const body = await readJson<StatusBody>(request);
  const list = <T>(value: unknown): T[] => (Array.isArray(value) ? value.slice(0, MAX_STATUS_ITEMS) : []);
  const id = (value: unknown) => (typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : null);

  const secretStates = await Promise.all(list<Record<string, unknown>>(body.secrets).map(async (item) => {
    const secretId = id(item?.id);
    const destroyToken = token(item?.destroyToken);
    if (!secretId || !destroyToken) return { id: item?.id ?? null, state: 'unknown' };
    return { id: secretId, ...(await secretStatus(secretId, destroyToken)) };
  }));

  const requestStates = await Promise.all(list<Record<string, unknown>>(body.requests).map(async (item) => {
    const requestToken = id(item?.token);
    const ownerToken = token(item?.ownerToken);
    if (!requestToken || !ownerToken) return { token: item?.token ?? null, state: 'unknown' };
    const result = await requestForOwner(requestToken, ownerToken, false);
    if (result.state === 'missing') return { token: requestToken, state: 'unknown' };
    if (result.state === 'closed') return { token: requestToken, state: result.reason };
    return { token: requestToken, ...result };
  }));

  return json({ secrets: secretStates, requests: requestStates });
});
