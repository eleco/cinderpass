import { describe, it, expect } from 'vitest';
import { MAX_SECRET_BYTES, validateCiphertextPayload, validatePassphraseProof } from '@/lib/api';

// Valid 12-byte IV: 12 bytes → 16 standard base64 chars (no padding)
const VALID_IV = btoa(String.fromCharCode(...new Array(12).fill(0)));
// Valid small ciphertext
const VALID_CT = btoa('hello world encrypted');
const VALID_SALT = `v2.${Buffer.alloc(16).toString('base64')}`;
const VALID_VERIFIER = Buffer.alloc(32, 1).toString('base64');

describe('validateCiphertextPayload', () => {
  it('returns null for valid ciphertext and IV', () => {
    expect(validateCiphertextPayload(VALID_CT, VALID_IV)).toBeNull();
  });

  it('rejects non-string ciphertext', () => {
    expect(validateCiphertextPayload(123, VALID_IV)).toBe('ciphertext and iv must be strings');
    expect(validateCiphertextPayload(null, VALID_IV)).toBe('ciphertext and iv must be strings');
    expect(validateCiphertextPayload(undefined, VALID_IV)).toBe('ciphertext and iv must be strings');
  });

  it('rejects non-string IV', () => {
    expect(validateCiphertextPayload(VALID_CT, null)).toBe('ciphertext and iv must be strings');
    expect(validateCiphertextPayload(VALID_CT, 42)).toBe('ciphertext and iv must be strings');
  });

  it('rejects empty or invalid base64 ciphertext', () => {
    expect(validateCiphertextPayload('', VALID_IV)).toBe('ciphertext is not valid base64');
    expect(validateCiphertextPayload('not!valid@base64#', VALID_IV)).toBe('ciphertext is not valid base64');
    expect(validateCiphertextPayload('AB==', VALID_IV)).toBe('ciphertext is not valid base64');
  });

  it('rejects empty or invalid base64 IV, including padded 16+2 strings', () => {
    expect(validateCiphertextPayload(VALID_CT, '')).toBe('iv is not valid base64');
    expect(validateCiphertextPayload(VALID_CT, 'not!valid@base64#')).toBe('iv is not valid base64');
    expect(validateCiphertextPayload(VALID_CT, `${VALID_IV}==`)).toBe('iv is not valid base64');
  });

  it('rejects ciphertext exceeding 64KB base64 limit', () => {
    const oversized = 'A'.repeat(87383);
    expect(validateCiphertextPayload(oversized, VALID_IV)).toBe('ciphertext exceeds maximum allowed size');
  });

  it('accepts valid base64 ciphertext at the maximum 64 KiB boundary', () => {
    const atLimit = 'A'.repeat(87380);
    expect(validateCiphertextPayload(atLimit, VALID_IV)).toBeNull();
  });

  it('rejects IV that is not 12 bytes', () => {
    // 8 bytes → 12 base64 chars
    const shortIv = btoa(String.fromCharCode(...new Array(8).fill(0)));
    expect(validateCiphertextPayload(VALID_CT, shortIv)).toBe('iv must be 12 bytes (AES-GCM)');

    // 16 bytes → 24 base64 chars
    const longIv = btoa(String.fromCharCode(...new Array(16).fill(0)));
    expect(validateCiphertextPayload(VALID_CT, longIv)).toBe('iv must be 12 bytes (AES-GCM)');
  });

  it('rejects base64url ciphertext that browser decryption would refuse', () => {
    expect(validateCiphertextPayload('abc_def-123=', VALID_IV)).toBe('ciphertext is not valid base64');
  });
});

describe('ciphertext size limit', () => {
  const iv = Buffer.alloc(12).toString('base64');
  const ciphertextOf = (bytes: number) => Buffer.alloc(bytes, 1).toString('base64');

  it('accepts MAX_SECRET_BYTES plus 16-byte GCM tag (65,535 bytes total)', () => {
    expect(MAX_SECRET_BYTES + 16).toBe(65_535);
    expect(validateCiphertextPayload(ciphertextOf(MAX_SECRET_BYTES + 16), iv)).toBeNull();
  });

  it('rejects a 64 KiB ciphertext', () => {
    expect(validateCiphertextPayload(ciphertextOf(65_536), iv)).toBe('ciphertext exceeds maximum allowed size');
  });
});

describe('validatePassphraseProof', () => {
  it('accepts a valid v2 salt and 32-byte verifier', () => {
    expect(validatePassphraseProof(VALID_SALT, VALID_VERIFIER)).toBeNull();
  });

  it('rejects missing salt or verifier', () => {
    expect(validatePassphraseProof(undefined, VALID_VERIFIER)).toBe('passphrase proof is required');
    expect(validatePassphraseProof(VALID_SALT, '')).toBe('passphrase proof is required');
  });

  it('rejects unversioned legacy or oversized salts', () => {
    expect(validatePassphraseProof(Buffer.alloc(16).toString('base64'), VALID_VERIFIER)).toBe('passphraseSalt must be a valid v2 salt');
    expect(validatePassphraseProof(`v2.${'A'.repeat(10_000)}`, VALID_VERIFIER)).toBe('passphraseSalt must be a valid v2 salt');
  });

  it('rejects malformed or oversized verifiers', () => {
    expect(validatePassphraseProof(VALID_SALT, 'short==')).toBe('passphraseVerifier must be a valid 32-byte proof');
    expect(validatePassphraseProof(VALID_SALT, 'A'.repeat(10_000))).toBe('passphraseVerifier must be a valid 32-byte proof');
  });
});
