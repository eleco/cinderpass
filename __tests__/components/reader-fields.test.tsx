// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SecretReader } from '@/components/forms';
import { SECRET_OPENED_EVENT, SecretHero } from '@/components/SecretHero';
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

describe('the page heading', () => {
  it('changes once the message is open, and the link-is-dead note moves into it', async () => {
    const heard = vi.fn();
    window.addEventListener(SECRET_OPENED_EVENT, heard);
    render(<SecretHero />);
    expect(screen.getByRole('heading', { name: 'Someone sent you a secret' })).toBeTruthy();
    await openSecret('4821');
    expect(await screen.findByRole('heading', { name: 'Here’s your secret' })).toBeTruthy();
    expect(screen.getByText(/this link won.t work again/)).toBeTruthy();
    expect(screen.queryByText(/Here it is\. The message has now been deleted/)).toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
    window.removeEventListener(SECRET_OPENED_EVENT, heard);
  });
});

describe('a Wi-Fi message', () => {
  it('offers a QR code that joins the network', async () => {
    await openSecret('Wi-Fi: HomeNet-5G\nPassword: correct horse');
    const button = await screen.findByRole('button', { name: /Show a QR code so another device can join this Wi-Fi/ });
    fireEvent.click(button);
    expect(screen.getByRole('img', { name: 'QR code to join HomeNet-5G' })).toBeTruthy();
  });

  it('offers nothing of the kind for other messages', async () => {
    await openSecret('User: me\nPassword: p');
    await screen.findByRole('button', { name: 'Copy User' });
    expect(screen.queryByRole('button', { name: /join this Wi-Fi/ })).toBeNull();
  });
});
