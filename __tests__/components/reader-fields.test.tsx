// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SecretReader } from '@/components/forms';
import { createSecretMaterial } from '@/lib/crypto';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function openSecret(message: string) {
  const encrypted = await createSecretMaterial(message);
  window.history.replaceState(null, '', `/secret/abc#k=${encodeURIComponent(encrypted.keyFragment)}`);
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST'
    ? { status: 200, ok: true, json: async () => ({ ciphertext: encrypted.ciphertext, iv: encrypted.iv, note: null }) }
    : { status: 200, ok: true, json: async () => ({ passphraseRequired: false, note: null }) }));
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<SecretReader id="abc" />);
  fireEvent.click(await screen.findByRole('button', { name: /Show the message/ }));
  fireEvent.click(screen.getByRole('button', { name: /Tap again to open/ }));
  return writeText;
}

describe('the opened message', () => {
  it('gives each "Label: value" line its own copy button that copies only the value', async () => {
    const writeText = await openSecret('Wi-Fi: HomeNet-5G\nPassword: correct horse battery staple');
    fireEvent.click(await screen.findByRole('button', { name: 'Copy Password' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('correct horse battery staple'));
    expect(screen.getByRole('button', { name: 'Copy Wi-Fi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copy message/ })).toBeTruthy();
  });

  it('shows a plain message as it is, with one copy button', async () => {
    await openSecret('the code is 4821');
    expect(await screen.findByText('the code is 4821')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Copy/ })).toHaveLength(1);
  });
});

describe('the reveal hint', () => {
  it('explains the second tap as a confirmation, not a double tap', async () => {
    await openSecretPage();
    expect(await screen.findByText(/asked to confirm, so chat-app previews can.t open it by accident/)).toBeTruthy();
    expect(screen.queryByText(/Tap twice/)).toBeNull();
  });
});

async function openSecretPage() {
  const encrypted = await createSecretMaterial('x');
  window.history.replaceState(null, '', `/secret/abc#k=${encodeURIComponent(encrypted.keyFragment)}`);
  vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => ({ passphraseRequired: false, note: null }) })));
  render(<SecretReader id="abc" />);
}
