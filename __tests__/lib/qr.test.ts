import { describe, expect, it } from 'vitest';
import jsQR from 'jsqr';
import { encodeQr, qrSvgData } from '@/lib/qr';
import { createSecretMaterial } from '@/lib/crypto';
import { createPassphraseProof } from '@/lib/passphrase';
import { createRequestKeys } from '@/lib/sealed';

// Renders a QrMatrix with a white quiet zone into an RGBA image buffer and scans it with jsQR,
// the same way a phone camera decodes a screen QR code.
function scanMatrix(text: string): string | null {
  const { size, modules } = encodeQr(text);
  const margin = 4;
  const scale = 4;
  const dim = (size + margin * 2) * scale;
  const rgba = new Uint8ClampedArray(dim * dim * 4);
  rgba.fill(255); // white background + quiet zone

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r * size + c]) continue;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const py = (r + margin) * scale + dy;
          const px = (c + margin) * scale + dx;
          const idx = (py * dim + px) * 4;
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 255;
        }
      }
    }
  }

  return jsQR(rgba, dim, dim)?.data ?? null;
}

describe('QR code encoder (ISO/IEC 18004)', () => {
  it('encodes and decodes a plain secret link with its #k fragment intact', async () => {
    const encrypted = await createSecretMaterial('door code 4821');
    const url = `https://www.cinderpass.com/secret/AbCdEfGhIjKlMnOpQrStUv#k=${encodeURIComponent(encrypted.keyFragment)}`;
    expect(scanMatrix(url)).toBe(url);
  });

  it('encodes and decodes a v2 passphrase-protected secret link', async () => {
    const proof = await createPassphraseProof('correct horse');
    const encrypted = await createSecretMaterial('wifi password', proof.keyMask);
    const url = `https://www.cinderpass.com/secret/AbCdEfGhIjKlMnOpQrStUv#k=${encodeURIComponent(encrypted.keyFragment)}`;
    expect(scanMatrix(url)).toBe(url);
  });

  it('encodes and decodes a sealed request link with its #pk P-256 public key fragment', async () => {
    const keys = await createRequestKeys();
    const url = `https://www.cinderpass.com/request/AbCdEfGhIjKlMnOpQrStUvWxYz012345#pk=${encodeURIComponent(keys.publicKey)}`;
    expect(scanMatrix(url)).toBe(url);
  });

  it('scans cleanly across all QR versions 1 through 15 (short, version-7+, and version-10+ 16-bit lengths)', () => {
    for (const totalBytes of [10, 22, 38, 58, 80, 100, 118, 145, 175, 205, 245, 280, 325, 355, 412]) {
      const prefix = 'https://c.io/';
      const full = prefix + 'a'.repeat(Math.max(0, totalBytes - prefix.length));
      expect(scanMatrix(full), `length ${full.length}`).toBe(full);
    }
  });

  it('handles UTF-8 characters and rejects inputs beyond Version 15 capacity', () => {
    const unicode = 'https://www.cinderpass.com/secret/abc#note=Café🔑';
    expect(scanMatrix(unicode)).toBe(unicode);
    expect(() => encodeQr('x'.repeat(500))).toThrow(/too long/i);
  });

  it('produces compact SVG path data with a 4-module quiet zone', () => {
    const { viewBoxSize, path } = qrSvgData('https://www.cinderpass.com/secret/abc#k=xyz');
    expect(viewBoxSize).toBeGreaterThanOrEqual(29);
    expect(path).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
  });
});
