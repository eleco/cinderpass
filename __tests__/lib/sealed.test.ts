import { describe, expect, it } from 'vitest';
import { createRequestKeys, openAnswer, sealAnswer } from '@/lib/sealed';

describe('sealed request answers', () => {
  it('round-trips an answer to the requester', async () => {
    const keys = await createRequestKeys();
    const sealed = await sealAnswer('Gate code 1234# 🔑', keys.publicKey);
    expect(await openAnswer(sealed, keys.privateKey)).toBe('Gate code 1234# 🔑');
  });

  it('produces values the API accepts', async () => {
    const keys = await createRequestKeys();
    const sealed = await sealAnswer('x', keys.publicKey);
    expect(sealed.epk).toMatch(/^[A-Za-z0-9+/]{86}[AEIMQUYcgkosw048]=$/);
    expect(sealed.iv).toHaveLength(16);
    expect(keys.ownerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('cannot be opened with another key pair', async () => {
    const [mine, theirs] = await Promise.all([createRequestKeys(), createRequestKeys()]);
    const sealed = await sealAnswer('secret', mine.publicKey);
    await expect(openAnswer(sealed, theirs.privateKey)).rejects.toThrow();
  });

  it('detects tampering', async () => {
    const keys = await createRequestKeys();
    const sealed = await sealAnswer('secret', keys.publicKey);
    const bytes = Uint8Array.from(atob(sealed.ciphertext), (c) => c.charCodeAt(0));
    bytes[0] ^= 1;
    await expect(openAnswer({ ...sealed, ciphertext: btoa(String.fromCharCode(...bytes)) }, keys.privateKey)).rejects.toThrow();
  });

  it('rejects a damaged public key with a readable message', async () => {
    await expect(sealAnswer('x', 'not-a-key')).rejects.toThrow(/damaged/);
  });
});
