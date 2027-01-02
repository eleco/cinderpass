export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToBytes(value: string, expectedLength?: number): Uint8Array<ArrayBuffer> {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('Invalid base64 encoding.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (bytesToBase64(bytes) !== value || (expectedLength !== undefined && bytes.length !== expectedLength)) {
    throw new Error('Invalid encoded length or padding.');
  }
  return bytes;
}

// Link keys: base64url without padding, so a web address carries them without escaping.
export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(value: string, expectedLength?: number): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) throw new Error('Invalid base64url encoding.');
  const standard = value.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = base64ToBytes(standard + '='.repeat((4 - (standard.length % 4)) % 4), expectedLength);
  if (bytesToBase64Url(bytes) !== value) throw new Error('Invalid encoded length or padding.');
  return bytes;
}

// Keys in links made before 2027 are standard base64 ("+", "/", "=" padding); newer ones are base64url.
export function linkKeyToBytes(value: string, expectedLength: number): Uint8Array<ArrayBuffer> {
  return /[+/=]/.test(value) ? base64ToBytes(value, expectedLength) : base64UrlToBytes(value, expectedLength);
}
