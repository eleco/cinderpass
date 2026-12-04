import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Runs the Lua scripts against a real Redis behind Upstash's REST protocol, e.g.
// serverless-redis-http (see README). Skipped unless TEST_REDIS_URL is set.
const redisUrl = process.env.TEST_REDIS_URL;
if (redisUrl) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(redisUrl).hostname)) {
    throw new Error('Integration tests flush the database; TEST_REDIS_URL must point at localhost.');
  }
  process.env.KV_REST_API_URL = redisUrl;
  process.env.KV_REST_API_TOKEN = process.env.TEST_REDIS_TOKEN ?? 'test-token';
}

import { getRedis } from '@/lib/redis';
import {
  createRequest, createSecret, destroyRequest, destroySecret, getRequest, getSecretMetadata, requestForOwner, revealSecret,
  secretStatus, submitSealedAnswer, submitToRequest,
} from '@/lib/store';
import { retrieve, secrets } from '../mocks/routes';

const createRoute = secrets.POST;
const { GET: metadataRoute, POST: retrieveRoute } = retrieve;

const DESTROY_TOKEN = 'ab'.repeat(32);
const secret = (overrides: Record<string, unknown> = {}) => ({
  ciphertext: Buffer.from('encrypted fixture with tag').toString('base64'),
  iv: Buffer.alloc(12).toString('base64'),
  note: 'sensitive label',
  expiresAt: new Date(Date.now() + 3600_000),
  passphraseRequired: false,
  passphraseSalt: null,
  passphraseVerifier: null,
  ...overrides,
});
const protectedSecret = () => secret({
  passphraseRequired: true, passphraseSalt: `v2.${Buffer.alloc(16).toString('base64')}`,
  passphraseVerifier: Buffer.alloc(32, 1).toString('base64'),
});
const WRONG = Buffer.alloc(32, 2).toString('base64');
const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe.skipIf(!redisUrl)('Redis store', () => {
  beforeAll(async () => { await getRedis().ping(); });
  beforeEach(async () => { await getRedis().flushdb(); });

  it('returns the payload to exactly one of many concurrent reveals and deletes it', async () => {
    const id = await createSecret(secret(), DESTROY_TOKEN);
    const results = await Promise.all(Array.from({ length: 10 }, () => revealSecret(id, null)));

    const opened = results.filter((r) => r.state === 'opened');
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatchObject({ payload: { note: 'sensitive label', passphraseRequired: false } });
    expect(results.filter((r) => r.state === 'closed')).toHaveLength(9);
    expect(await getRedis().exists(`secret:${id}`)).toBe(0);
    expect(await getSecretMetadata(id)).toEqual({ state: 'closed', reason: 'opened' });
  });

  it('counts failed passphrase proofs, locks after five, and never burns a locked secret', async () => {
    const id = await createSecret(protectedSecret(), DESTROY_TOKEN);

    expect(await revealSecret(id, null)).toEqual({ state: 'proof_required' });
    for (let remaining = 4; remaining >= 0; remaining--) {
      expect(await revealSecret(id, WRONG)).toEqual({ state: 'wrong', remaining });
    }
    expect(await revealSecret(id, protectedSecret().passphraseVerifier)).toEqual({ state: 'locked' });
    expect(await getRedis().exists(`secret:${id}`)).toBe(1);
  });

  it('serializes concurrent wrong guesses so no more than five are counted', async () => {
    const id = await createSecret(protectedSecret(), DESTROY_TOKEN);
    const results = await Promise.all(Array.from({ length: 12 }, () => revealSecret(id, WRONG)));
    expect(results.filter((r) => r.state === 'wrong')).toHaveLength(5);
    expect(results.filter((r) => r.state === 'locked')).toHaveLength(7);
  });

  it('opens a protected secret with the correct proof', async () => {
    const id = await createSecret(protectedSecret(), DESTROY_TOKEN);
    await revealSecret(id, WRONG);
    const result = await revealSecret(id, protectedSecret().passphraseVerifier);
    expect(result).toMatchObject({ state: 'opened', payload: { passphraseRequired: true, passphraseSalt: protectedSecret().passphraseSalt } });
  });

  it('destroys only with the right token', async () => {
    const id = await createSecret(secret(), DESTROY_TOKEN);
    expect(await destroySecret(id, 'cd'.repeat(32))).toEqual({ state: 'forbidden' });
    expect(await destroySecret(id, DESTROY_TOKEN.toUpperCase())).toEqual({ state: 'destroyed' });
    expect(await revealSecret(id, null)).toEqual({ state: 'closed', reason: 'destroyed' });
    expect(await destroySecret(id, DESTROY_TOKEN)).toEqual({ state: 'closed', reason: 'destroyed' });
    expect(await destroySecret('unknown', DESTROY_TOKEN)).toEqual({ state: 'missing' });
  });

  it('lets Redis expire secrets and reports them as expired', async () => {
    const id = await createSecret(secret({ expiresAt: new Date(Date.now() + 300) }), DESTROY_TOKEN);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await getRedis().exists(`secret:${id}`)).toBe(0);
    expect(await revealSecret(id, null)).toEqual({ state: 'closed', reason: 'expired' });
  });

  it('gives every key an expiry', async () => {
    const id = await createSecret(protectedSecret(), DESTROY_TOKEN);
    await revealSecret(id, WRONG);
    const token = await createRequest({ label: 'Prod DB password', note: null, expiresAt: new Date(Date.now() + 3600_000) });
    await submitToRequest(token, { ...secret(), note: null });
    const opened = await createSecret(secret(), DESTROY_TOKEN);
    await revealSecret(opened, null);

    const keys = await getRedis().keys('*');
    expect(keys.length).toBeGreaterThanOrEqual(6);
    for (const key of keys) expect(await getRedis().pttl(key), key).toBeGreaterThan(0);
  });

  it('accepts one secret per request and closes the request when the secret is opened', async () => {
    const expiresAt = new Date(Date.now() + 3600_000);
    const token = await createRequest({ label: 'Prod DB password', note: 'rotate after', expiresAt });
    expect(await getRequest(token)).toMatchObject({ state: 'open', label: 'Prod DB password', note: 'rotate after' });

    const submitted = await submitToRequest(token, { ...secret(), note: null });
    expect(submitted.state).toBe('submitted');
    expect(await submitToRequest(token, { ...secret(), note: null })).toEqual({ state: 'closed' });
    expect(await getRequest(token)).toMatchObject({ state: 'used' });
    expect(await submitToRequest('unknown', { ...secret(), note: null })).toEqual({ state: 'missing' });

    const id = (submitted as { id: string }).id;
    expect(await getRedis().pttl(`secret:${id}`)).toBeLessThanOrEqual(expiresAt.getTime() - Date.now() + 50);
    expect(await destroySecret(id, DESTROY_TOKEN)).toEqual({ state: 'no_token' });
    expect(await revealSecret(id, null)).toMatchObject({ state: 'opened', payload: { note: 'Prod DB password' } });
    expect(await getRedis().exists(`request:${token}`)).toBe(0);
    expect(await getRequest(token)).toEqual({ state: 'closed', reason: 'opened' });
    expect(await submitToRequest(token, { ...secret(), note: null })).toEqual({ state: 'closed' });
  });

  it('works end to end through the route handlers', async () => {
    const created = await createRoute(new Request('http://localhost/api/secrets', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ciphertext: secret().ciphertext, iv: secret().iv, ttlHours: 1 }),
    }) as never);
    const { id } = await created.json();

    expect((await metadataRoute(new Request(`http://localhost/api/retrieve/${id}`), params(id))).status).toBe(200);
    const post = () => retrieveRoute(new Request(`http://localhost/api/retrieve/${id}`, { method: 'POST', body: '{}' }), params(id));
    const first = await post();
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ ciphertext: secret().ciphertext, iv: secret().iv, note: null });
    expect((await post()).status).toBe(410);
  });
  // ── Read receipts ──────────────────────────────────────────────────────────────────

  it('tells the sender when a secret was opened, and only the sender', async () => {
    const id = await createSecret(secret(), DESTROY_TOKEN);
    expect(await secretStatus(id, DESTROY_TOKEN)).toMatchObject({ state: 'waiting', attempts: 0 });
    expect(await secretStatus(id, 'cd'.repeat(32))).toEqual({ state: 'forbidden' });

    const before = Date.now();
    await revealSecret(id, null);
    const status = await secretStatus(id, DESTROY_TOKEN);
    expect(status.state).toBe('opened');
    expect((status as { at: number }).at).toBeGreaterThanOrEqual(before);
    // The receipt holds no payload.
    expect(await getRedis().hgetall(`secret:${id}:receipt`)).not.toHaveProperty('ciphertext');
    expect(await secretStatus('unknown', DESTROY_TOKEN)).toEqual({ state: 'unknown' });
  });

  it('reports wrong passphrase tries, then the lock', async () => {
    const id = await createSecret(protectedSecret(), DESTROY_TOKEN);
    await revealSecret(id, WRONG);
    await revealSecret(id, WRONG);
    expect(await secretStatus(id, DESTROY_TOKEN)).toMatchObject({ state: 'waiting', attempts: 2 });
    for (let i = 0; i < 3; i++) await revealSecret(id, WRONG);
    expect(await secretStatus(id, DESTROY_TOKEN)).toEqual({ state: 'locked', attempts: 5 });
  });

  it('reports a deleted secret and an expired one', async () => {
    const deleted = await createSecret(secret(), DESTROY_TOKEN);
    await destroySecret(deleted, DESTROY_TOKEN);
    expect(await secretStatus(deleted, DESTROY_TOKEN)).toMatchObject({ state: 'destroyed' });

    const expiring = await createSecret(secret({ expiresAt: new Date(Date.now() + 300) }), DESTROY_TOKEN);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await secretStatus(expiring, DESTROY_TOKEN)).toMatchObject({ state: 'expired' });
    // The receipt outlives the secret.
    expect(await getRedis().pttl(`secret:${expiring}:receipt`)).toBeGreaterThan(6 * 24 * 3600_000);
  });

  // ── Sealed requests ────────────────────────────────────────────────────────────────

  const OWNER = 'o'.repeat(43);
  const answer = { ciphertext: Buffer.from('sealed answer').toString('base64'), iv: Buffer.alloc(12).toString('base64'), epk: `B${'A'.repeat(85)}A=` };

  it('stores one sealed answer and hands it to the owner once', async () => {
    const token = await createRequest({ label: 'Gate code', note: null, expiresAt: new Date(Date.now() + 3600_000), ownerToken: OWNER });
    expect(await getRequest(token)).toMatchObject({ state: 'open', sealed: true });
    expect(await requestForOwner(token, OWNER, false)).toMatchObject({ state: 'waiting' });
    expect(await requestForOwner(token, OWNER, true)).toMatchObject({ state: 'waiting' });

    expect(await submitSealedAnswer(token, answer)).toBe('submitted');
    expect(await submitSealedAnswer(token, answer)).toBe('closed');
    expect(await getRequest(token)).toMatchObject({ state: 'used' });
    // The answer waits up to 7 days, even past the request link's own expiry.
    expect(await getRedis().pttl(`request:${token}`)).toBeGreaterThan(6 * 24 * 3600_000);

    expect(await requestForOwner(token, 'x'.repeat(43), true)).toEqual({ state: 'forbidden' });
    expect(await requestForOwner(token, OWNER, false)).toMatchObject({ state: 'answered' });
    expect(await requestForOwner(token, OWNER, true)).toEqual({ state: 'opened', answer });
    expect(await getRedis().exists(`request:${token}`)).toBe(0);
    expect(await requestForOwner(token, OWNER, true)).toEqual({ state: 'closed', reason: 'opened' });
  });

  it('keeps the two request flows apart', async () => {
    const expiresAt = new Date(Date.now() + 3600_000);
    const sealed = await createRequest({ label: 'a', note: null, expiresAt, ownerToken: OWNER });
    expect(await submitToRequest(sealed, { ...secret(), note: null })).toEqual({ state: 'sealed' });
    const plain = await createRequest({ label: 'b', note: null, expiresAt });
    expect(await submitSealedAnswer(plain, answer)).toBe('not_sealed');
    expect(await submitSealedAnswer('unknown', answer)).toBe('missing');
  });

  it('refuses answers after the request expires', async () => {
    const token = await createRequest({ label: 'a', note: null, expiresAt: new Date(Date.now() + 300), ownerToken: OWNER });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await submitSealedAnswer(token, answer)).toBe('closed');
    expect(await requestForOwner(token, OWNER, false)).toEqual({ state: 'closed', reason: 'expired' });
  });

  it('cancels a sealed request only with its owner token, closing the link and deleting any unread answer', async () => {
    const expiresAt = new Date(Date.now() + 3600_000);
    const plain = await createRequest({ label: 'legacy', note: null, expiresAt });
    expect(await destroyRequest(plain, OWNER)).toEqual({ state: 'no_token' });
    expect(await destroyRequest('unknown', OWNER)).toEqual({ state: 'missing' });

    const token = await createRequest({ label: 'Gate code', note: null, expiresAt, ownerToken: OWNER });
    expect(await destroyRequest(token, 'x'.repeat(43))).toEqual({ state: 'forbidden' });
    expect(await destroyRequest(token, OWNER)).toEqual({ state: 'destroyed' });
    expect(await getRedis().exists(`request:${token}`)).toBe(0);
    expect(await getRequest(token)).toEqual({ state: 'closed', reason: 'destroyed' });
    expect(await submitSealedAnswer(token, answer)).toBe('closed');
    expect(await requestForOwner(token, OWNER, false)).toEqual({ state: 'closed', reason: 'destroyed' });
    expect(await destroyRequest(token, OWNER)).toEqual({ state: 'closed', reason: 'destroyed' });

    const answered = await createRequest({ label: 'Pin', note: null, expiresAt, ownerToken: OWNER });
    expect(await submitSealedAnswer(answered, answer)).toBe('submitted');
    expect(await destroyRequest(answered, OWNER)).toEqual({ state: 'destroyed' });
    expect(await getRedis().exists(`request:${answered}`)).toBe(0);
  });
});
