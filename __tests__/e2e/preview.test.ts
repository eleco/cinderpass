import { describe, expect, it } from 'vitest';
import { createSecretMaterial, decryptSecretMaterial, resolveSecretKey } from '@/lib/crypto';
import { createPassphraseProof, derivePassphraseSecrets } from '@/lib/passphrase';

// End-to-end smoke test against a running deployment, e.g. `npm run preview`:
//   PREVIEW_URL=http://localhost:8787 npx vitest run __tests__/e2e
// It drives the API as the browser forms do, including the client-side encryption.
// Everything it creates is opened or destroyed; skipped unless PREVIEW_URL is set.
const base = process.env.PREVIEW_URL;

const post = (path: string, body: unknown) => fetch(`${base}${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
const get = (path: string) => fetch(`${base}${path}`);

async function create(text: string, passphrase?: string) {
  const proof = passphrase ? await createPassphraseProof(passphrase) : null;
  const material = await createSecretMaterial(text, proof?.keyMask);
  const res = await post('/api/secrets', {
    ciphertext: material.ciphertext, iv: material.iv, note: 'e2e smoke test', ttlHours: 1,
    passphraseRequired: Boolean(proof), passphraseSalt: proof?.salt, passphraseVerifier: proof?.verifier,
  });
  expect(res.status).toBe(200);
  const data = await res.json() as { url: string; id: string; destroyToken: string };
  return { ...data, keyFragment: material.keyFragment };
}

describe.skipIf(!base)('preview deployment', () => {
  it('serves the pages, the link-page shells and their scripts', async () => {
    for (const path of ['/', '/faq', '/secret/abc123', '/request/abc123']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('content-security-policy'), path).toContain("default-src 'self'");
      const html = await res.text();
      const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
      expect(scripts.length, path).toBeGreaterThan(0);
      for (const src of scripts) expect((await get(src)).status, src).toBe(200);
    }
    expect((await get('/secret/abc123')).headers.get('cache-control')).toBe('no-store');
    expect(await (await get('/api/version')).json()).toHaveProperty('commit');
  });

  it('creates, opens once, and then refuses a plain secret', async () => {
    const secret = await create('the spare key is under the blue pot');
    expect(secret.url).toBe(`${base}/secret/${secret.id}`);
    expect(await (await get(`/api/retrieve/${secret.id}`)).json())
      .toEqual({ passphraseRequired: false, passphraseSalt: null, note: 'e2e smoke test' });

    const opened = await (await post(`/api/retrieve/${secret.id}`, {})).json();
    const key = await resolveSecretKey(secret.keyFragment, null);
    expect(await decryptSecretMaterial({ ciphertext: opened.ciphertext, iv: opened.iv, key }))
      .toBe('the spare key is under the blue pot');

    expect((await post(`/api/retrieve/${secret.id}`, {})).status).toBe(410);
    expect((await get(`/api/retrieve/${secret.id}`)).status).toBe(410);
  });

  it('counts a wrong passphrase, then opens with the right one', async () => {
    const secret = await create('door code 4821', 'correct horse');
    const meta = await (await get(`/api/retrieve/${secret.id}`)).json();
    expect(meta.passphraseRequired).toBe(true);

    const wrong = await derivePassphraseSecrets('wrong guess', meta.passphraseSalt);
    const refused = await post(`/api/retrieve/${secret.id}`, { passphraseVerifier: wrong.verifier });
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toContain('4 attempts remaining');

    const right = await derivePassphraseSecrets('correct horse', meta.passphraseSalt);
    const opened = await (await post(`/api/retrieve/${secret.id}`, { passphraseVerifier: right.verifier })).json();
    const key = await resolveSecretKey(secret.keyFragment, { passphrase: 'correct horse', keyMask: right.keyMask });
    expect(await decryptSecretMaterial({ ciphertext: opened.ciphertext, iv: opened.iv, key })).toBe('door code 4821');
  });

  it('destroys a secret only with its destroy token', async () => {
    const secret = await create('wifi password');
    expect((await post(`/api/secrets/${secret.id}/destroy`, { destroyToken: 'ab'.repeat(32) })).status).toBe(403);
    expect((await post(`/api/secrets/${secret.id}/destroy`, { destroyToken: secret.destroyToken })).status).toBe(200);
    expect((await post(`/api/retrieve/${secret.id}`, {})).status).toBe(410);
  });

  it('runs the request flow: create, look up, submit once, open', async () => {
    const created = await (await post('/api/requests', { label: 'Gate code', note: 'thanks', ttlHours: 1 })).json();
    const token = created.requestUrl.split('/request/')[1];
    expect(created.requestUrl).toBe(`${base}/request/${token}`);
    expect(await (await get(`/api/requests/${token}`)).json())
      .toMatchObject({ state: 'open', label: 'Gate code', note: 'thanks' });

    const material = await createSecretMaterial('1234#');
    const submitted = await (await post(`/api/requests/${token}/submit`, {
      ciphertext: material.ciphertext, iv: material.iv, note: 'Gate code',
    })).json();
    expect((await post(`/api/requests/${token}/submit`, { ciphertext: material.ciphertext, iv: material.iv })).status).toBe(410);
    expect((await get(`/api/requests/${token}`)).status).toBe(200);

    const id = submitted.revealUrl.split('/secret/')[1];
    const opened = await (await post(`/api/retrieve/${id}`, {})).json();
    const key = await resolveSecretKey(material.keyFragment, null);
    expect(await decryptSecretMaterial({ ciphertext: opened.ciphertext, iv: opened.iv, key })).toBe('1234#');
    // Opening the answer closes the request it came from.
    expect((await get(`/api/requests/${token}`)).status).toBe(410);

    // A sealed request can be cancelled by its owner before anyone answers it.
    const ownerToken = 'o'.repeat(43);
    const cancellable = await (await post('/api/requests', { label: 'Alarm', ttlHours: 1, ownerToken })).json();
    expect((await post(`/api/requests/${cancellable.token}/destroy`, { ownerToken: 'x'.repeat(43) })).status).toBe(403);
    expect((await post(`/api/requests/${cancellable.token}/destroy`, { ownerToken })).status).toBe(200);
    expect((await get(`/api/requests/${cancellable.token}`)).status).toBe(410);
  });

  it('rate limits secret creation per client', async () => {
    // Invalid bodies are counted but store nothing. Cloudflare's counters are approximate and
    // sync with a delay, so on a live deployment requests are spread out and blocking only
    // has to start, not be exact.
    const statuses: number[] = [];
    for (let i = 0; i < 40 && !statuses.includes(429); i++) {
      statuses.push((await post('/api/secrets', {})).status);
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    expect(statuses).toContain(429);
    expect(statuses.filter((s) => s !== 429).every((s) => s === 400)).toBe(true);
  }, 30_000);
});
