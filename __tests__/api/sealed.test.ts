import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ratelimitMock, storeMock } from '../mocks/store';

vi.mock('@/lib/store', () => storeMock);
vi.mock('@/lib/ratelimit', () => ratelimitMock);

import { answer, requestDestroy, requests, status, submit } from '../mocks/routes';
import { createRequestKeys, sealAnswer } from '@/lib/sealed';

const post = (url: string, body: unknown) =>
  new Request(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) as never;
const params = (token: string) => ({ params: Promise.resolve({ token }) });
const OWNER = 'o'.repeat(43);

beforeEach(() => vi.clearAllMocks());

describe('sealed requests', () => {
  it('stores the owner token when creating a request', async () => {
    storeMock.createRequest.mockResolvedValue('tok');
    const res = await requests.POST(post('http://localhost/api/requests', { label: 'Gate code', ownerToken: OWNER }));
    expect(res.status).toBe(200);
    expect((await res.json()).token).toBe('tok');
    expect(storeMock.createRequest.mock.calls[0][0].ownerToken).toBe(OWNER);
  });

  it('rejects a malformed owner token', async () => {
    const res = await requests.POST(post('http://localhost/api/requests', { label: 'x', ownerToken: 'short' }));
    expect(res.status).toBe(400);
  });

  it('accepts a sealed answer produced by the browser code', async () => {
    storeMock.submitSealedAnswer.mockResolvedValue('submitted');
    const sealed = await sealAnswer('1234#', (await createRequestKeys()).publicKey);
    const res = await submit.POST(post('http://localhost/api/requests/tok/submit', { sealed: true, ...sealed }), params('tok'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: true });
    expect(storeMock.submitSealedAnswer).toHaveBeenCalledWith('tok', sealed);
  });

  it('rejects a sealed answer without a valid public key', async () => {
    const res = await submit.POST(post('http://localhost/api/requests/tok/submit', {
      sealed: true, ciphertext: btoa('x'), iv: btoa('123456789012'), epk: 'nope',
    }), params('tok'));
    expect(res.status).toBe(400);
    expect(storeMock.submitSealedAnswer).not.toHaveBeenCalled();
  });

  it('refuses a link-back answer to a sealed request', async () => {
    storeMock.submitToRequest.mockResolvedValue({ state: 'sealed' });
    const res = await submit.POST(post('http://localhost/api/requests/tok/submit', { ciphertext: btoa('x'), iv: btoa('123456789012') }), params('tok'));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/incomplete/);
  });

  it('returns the answer to its owner only', async () => {
    storeMock.requestForOwner.mockResolvedValueOnce({ state: 'opened', answer: { ciphertext: 'c', iv: 'i', epk: 'e' } });
    const ok = await answer.POST(post('http://localhost/api/requests/tok/answer', { ownerToken: OWNER }), params('tok'));
    expect(await ok.json()).toEqual({ ciphertext: 'c', iv: 'i', epk: 'e' });
    expect(storeMock.requestForOwner).toHaveBeenCalledWith('tok', OWNER, true);

    storeMock.requestForOwner.mockResolvedValueOnce({ state: 'forbidden' });
    const no = await answer.POST(post('http://localhost/api/requests/tok/answer', { ownerToken: OWNER }), params('tok'));
    expect(no.status).toBe(403);
  });

  it('says when there is no answer yet', async () => {
    storeMock.requestForOwner.mockResolvedValue({ state: 'waiting', expiresAt: 1 });
    const res = await answer.POST(post('http://localhost/api/requests/tok/answer', { ownerToken: OWNER }), params('tok'));
    expect(res.status).toBe(409);
  });

  it('cancels a request only for its owner and reports closed states', async () => {
    storeMock.destroyRequest.mockResolvedValueOnce({ state: 'destroyed' });
    const ok = await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: OWNER }), params('tok'));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ destroyed: true });
    expect(storeMock.destroyRequest).toHaveBeenCalledWith('tok', OWNER);

    expect((await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: 'short' }), params('tok'))).status).toBe(400);

    storeMock.destroyRequest.mockResolvedValueOnce({ state: 'forbidden' });
    expect((await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: OWNER }), params('tok'))).status).toBe(403);

    storeMock.destroyRequest.mockResolvedValueOnce({ state: 'missing' });
    expect((await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: OWNER }), params('tok'))).status).toBe(404);

    storeMock.destroyRequest.mockResolvedValueOnce({ state: 'closed', reason: 'destroyed' });
    expect((await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: OWNER }), params('tok'))).status).toBe(410);

    storeMock.destroyRequest.mockResolvedValueOnce({ state: 'no_token' });
    expect((await requestDestroy.POST(post('http://localhost/api/requests/tok/destroy', { ownerToken: OWNER }), params('tok'))).status).toBe(409);

    storeMock.requestForOwner.mockResolvedValueOnce({ state: 'closed', reason: 'destroyed' });
    const closedAnswer = await answer.POST(post('http://localhost/api/requests/tok/answer', { ownerToken: OWNER }), params('tok'));
    expect(closedAnswer.status).toBe(410);
    expect((await closedAnswer.json()).error).toBe('Request was cancelled');
  });
});

describe('POST /api/status', () => {
  it('reports secrets and requests without consuming anything', async () => {
    storeMock.secretStatus.mockResolvedValue({ state: 'opened', at: 123 });
    storeMock.requestForOwner.mockResolvedValue({ state: 'answered', answeredAt: 456 });
    const res = await status.POST(post('http://localhost/api/status', {
      secrets: [{ id: 'abc', destroyToken: 'ab'.repeat(32) }],
      requests: [{ token: 'tok', ownerToken: OWNER }],
    }));
    expect(await res.json()).toEqual({
      secrets: [{ id: 'abc', state: 'opened', at: 123 }],
      requests: [{ token: 'tok', state: 'answered', answeredAt: 456 }],
    });
    expect(storeMock.requestForOwner).toHaveBeenCalledWith('tok', OWNER, false);
  });

  it('skips malformed entries and caps the list', async () => {
    storeMock.secretStatus.mockResolvedValue({ state: 'unknown' });
    const res = await status.POST(post('http://localhost/api/status', {
      secrets: [{ id: '../x', destroyToken: 'ab'.repeat(32) }, ...Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, destroyToken: 'ab'.repeat(32) }))],
    }));
    const data = await res.json();
    expect(data.secrets).toHaveLength(25);
    expect(data.secrets[0]).toEqual({ id: '../x', state: 'unknown' });
    expect(storeMock.secretStatus).toHaveBeenCalledTimes(24);
  });
});
