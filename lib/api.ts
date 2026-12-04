import { redisConfig } from './redis';

export function requireStore() {
  if (redisConfig()) {
    return null;
  }

  return Response.json(
    { error: 'Server is not configured: KV_REST_API_URL and KV_REST_API_TOKEN are missing.' },
    { status: 503 },
  );
}

export function logRouteError(route: string, error: unknown) {
  console.error(`[${route}]`, error);
}

// Canonical standard base64 (non-empty, padded, zeroed unused pad bits), matching what
// browser decryption (lib/encoding.ts base64ToBytes) accepts.
const CANONICAL_B64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{4}|[A-Za-z0-9+/][AQgw]==|[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=)$/;

// Max ciphertext size: base64 of at most 65,535 bytes (just under 64 KiB), so up to 65,519
// UTF-8 bytes of plaintext plus the 16-byte GCM tag: enough for any credential or token,
// and bounds storage abuse.
export const MAX_CIPHERTEXT_B64_LENGTH = 87382; // ceil(65536 * 4/3)
export const MAX_SECRET_BYTES = 65_519;

// v2 passphrase proof (lib/passphrase.ts): 16-byte random salt ("v2.<24 b64>") and 32-byte verifier ("<44 b64>").
const PASSPHRASE_SALT_RE = /^v2\.[A-Za-z0-9+/]{21}[AQgw]==$/;
const PASSPHRASE_VERIFIER_RE = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/;

// AES-GCM IV must be exactly 12 bytes → 16 standard base64 chars (no padding).
const AES_GCM_IV_B64_LENGTH = 16;

export function validateCiphertextPayload(ciphertext: unknown, iv: unknown): string | null {
  if (typeof ciphertext !== 'string' || typeof iv !== 'string') {
    return 'ciphertext and iv must be strings';
  }
  if (ciphertext.length > MAX_CIPHERTEXT_B64_LENGTH) {
    return 'ciphertext exceeds maximum allowed size';
  }
  if (!CANONICAL_B64_RE.test(ciphertext)) {
    return 'ciphertext is not valid base64';
  }
  if (iv.length > 64 || !CANONICAL_B64_RE.test(iv)) {
    return 'iv is not valid base64';
  }
  if (iv.length !== AES_GCM_IV_B64_LENGTH) {
    return 'iv must be 12 bytes (AES-GCM)';
  }
  return null;
}

export function validatePassphraseProof(salt: unknown, verifier: unknown): string | null {
  if (typeof salt !== 'string' || !salt || typeof verifier !== 'string' || !verifier) {
    return 'passphrase proof is required';
  }
  if (!PASSPHRASE_SALT_RE.test(salt)) {
    return 'passphraseSalt must be a valid v2 salt';
  }
  if (!PASSPHRASE_VERIFIER_RE.test(verifier)) {
    return 'passphraseVerifier must be a valid 32-byte proof';
  }
  return null;
}
