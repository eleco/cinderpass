// Sealed request answers: the requester's browser makes a P-256 key pair. The public half
// travels in the request link's fragment (never sent to the server), the private half stays
// in the requester's browser. The responder encrypts to it with ECDH + HKDF + AES-256-GCM, so
// neither the server nor anyone who later sees the request link can read the answer.

import { base64ToBytes, bytesToBase64 } from './encoding';

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const INFO = new TextEncoder().encode('cinderpass sealed request answer v1');

export type RequestKeys = { publicKey: string; privateKey: JsonWebKey; ownerToken: string };
export type SealedPayload = { ciphertext: string; iv: string; epk: string };

function base64url(bytes: Uint8Array) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createRequestKeys(): Promise<RequestKeys> {
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return {
    publicKey: bytesToBase64(publicKey),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
    ownerToken: base64url(crypto.getRandomValues(new Uint8Array(32))),
  };
}

// The ephemeral public key is the HKDF salt, binding the AES key to this one answer.
async function answerKey(privateKey: CryptoKey, publicKey: CryptoKey, epk: Uint8Array<ArrayBuffer>, usage: KeyUsage) {
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const material = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: epk, info: INFO }, material, { name: 'AES-GCM', length: 256 }, false, [usage],
  );
}

export async function sealAnswer(plaintext: string, requesterPublicKey: string): Promise<SealedPayload> {
  let recipient: CryptoKey;
  try {
    recipient = await crypto.subtle.importKey('raw', base64ToBytes(requesterPublicKey, 65), ECDH, false, []);
  } catch {
    throw new Error('This request link is damaged. Ask for the link again.');
  }
  const ephemeral = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const epk = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const key = await answerKey(ephemeral.privateKey, recipient, epk, 'encrypt');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return { ciphertext: bytesToBase64(new Uint8Array(ciphertext)), iv: bytesToBase64(iv), epk: bytesToBase64(epk) };
}

export async function openAnswer(payload: SealedPayload, requesterPrivateKey: JsonWebKey): Promise<string> {
  const privateKey = await crypto.subtle.importKey('jwk', requesterPrivateKey, ECDH, false, ['deriveBits']);
  const epk = base64ToBytes(payload.epk, 65);
  const sender = await crypto.subtle.importKey('raw', epk, ECDH, false, []);
  const key = await answerKey(privateKey, sender, epk, 'decrypt');
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64ToBytes(payload.iv, 12) }, key, base64ToBytes(payload.ciphertext));
  return new TextDecoder().decode(plaintext);
}
