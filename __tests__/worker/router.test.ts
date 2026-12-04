import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ratelimitMock, storeMock } from '../mocks/store';

vi.mock('@/lib/store', () => storeMock);
vi.mock('@/lib/ratelimit', () => ratelimitMock);

import worker, { type Env } from '@/worker/index';

const assets = vi.fn(async (input: Request | string) => {
  const path = new URL(typeof input === 'string' ? input : input.url).pathname;
  return new Response(`asset:${path}`, { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public' } });
});
const allow = { limit: async () => ({ success: true }) };
const env: Env = { ASSETS: { fetch: assets }, RATE_LIMIT_10: allow, RATE_LIMIT_20: allow, RATE_LIMIT_30: allow };
const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://www.cinderpass.com${path}`, init), env);

beforeEach(() => { vi.clearAllMocks(); });

describe('worker routing', () => {
  it('permanently redirects the old comparison page address, keeping the query', async () => {
    for (const path of ['/one-time-secret-alternatives', '/one-time-secret-alternatives/']) {
      const res = await call(`${path}?ref=x`);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://www.cinderpass.com/secret-sharing-tools?ref=x');
    }
    expect(assets).not.toHaveBeenCalled();
  });

  it('routes API calls to their handlers with the path parameter', async () => {
    storeMock.getSecretMetadata.mockResolvedValue({ state: 'active', passphraseRequired: false, passphraseSalt: null, note: null });
    const res = await call('/api/retrieve/abc_DEF-123');
    expect(res.status).toBe(200);
    expect(storeMock.getSecretMetadata).toHaveBeenCalledWith('abc_DEF-123');

    storeMock.destroyRequest.mockResolvedValue({ state: 'destroyed' });
    const cancel = await call('/api/requests/req_123/destroy', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ownerToken: 'o'.repeat(43) }),
    });
    expect(cancel.status).toBe(200);
    expect(storeMock.destroyRequest).toHaveBeenCalledWith('req_123', 'o'.repeat(43));
  });

  it('serves request metadata for the static request page', async () => {
    storeMock.getRequest.mockResolvedValue({ state: 'open', label: 'Gate code', note: null, expiresAt: new Date(0) });
    const res = await call('/api/requests/tok');
    expect(await res.json()).toEqual({ state: 'open', label: 'Gate code', note: null, expiresAt: '1970-01-01T00:00:00.000Z' });
  });

  it('returns 405 for a known path with the wrong method and 404 for unknown API paths', async () => {
    expect((await call('/api/secrets')).status).toBe(405);
    expect((await call('/api/nope')).status).toBe(404);
  });

  it('rejects path parameters outside the token alphabet before touching the store', async () => {
    expect((await call('/api/retrieve/a:b')).status).toBe(404);
    expect(storeMock.getSecretMetadata).not.toHaveBeenCalled();
  });

  it('serves /api/version from the build-time asset', async () => {
    expect(await (await call('/api/version')).text()).toBe('asset:/version.json');
  });

  it('serves the static shell for single-use link pages, uncached and unindexed', async () => {
    const res = await call('/secret/abc123');
    expect(await res.text()).toBe('asset:/secret');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(await (await call('/request/tok')).text()).toBe('asset:/request');
  });

  it('applies security headers to every Worker response', async () => {
    for (const path of ['/secret/abc', '/api/nope', '/api/version']) {
      const res = await call(path);
      expect(res.headers.get('Content-Security-Policy')).toContain("connect-src 'self';");
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    }
  });
});
