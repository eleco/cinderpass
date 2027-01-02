// @vitest-environment jsdom
// Behaviours found missing by the post-launch review of the redesign.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PasswordGenerator } from '@/components/PasswordGenerator';
import { Outbox } from '@/components/Outbox';
import { RequestSubmitForm, SecretCreateForm, SecretReader, SecretReaderFromPath, SecretRequestForm } from '@/components/forms';
import { RequestPageContent } from '@/components/RequestPageContent';
import { SiteHeader } from '@/components/SiteHeader';
import { SendBox } from '@/components/SendBox';
import { ArchitectureMap } from '@/components/ArchitectureMap';
import { JsonLd } from '@/components/JsonLd';
import OTSAlternativesPage from '@/app/secret-sharing-tools/page';
import { MAX_SECRET_BYTES } from '@/lib/api';
import { createSecretMaterial } from '@/lib/crypto';
import { OUTBOX_EVENT, listRequests, rememberRequest } from '@/lib/outbox';
import { createPassphraseProof } from '@/lib/passphrase';
import { createRequestKeys, sealAnswer } from '@/lib/sealed';

const DAY = 24 * 3600_000;

function mockApi(routes: Record<string, (body: Record<string, unknown>) => [number, unknown]>) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const handler = routes[new URL(url, 'http://x').pathname];
    if (!handler) throw new Error(`unexpected ${url}`);
    const [status, body] = handler(JSON.parse(String(init?.body ?? '{}')));
    return { status, ok: status < 400, json: async () => body };
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('password generator', () => {
  it('keeps the send form in step with the password on screen', async () => {
    render(<PasswordGenerator />);
    const shown = () => screen.getByTestId('generated-password').textContent;
    await waitFor(() => expect(shown()).toMatch(/\S{20}/));
    fireEvent.click(screen.getByRole('button', { name: /Send it as a one-time link/ }));
    fireEvent.click(screen.getByRole('button', { name: 'New password' }));
    await waitFor(() => expect((screen.getByLabelText('Your secret') as HTMLTextAreaElement).value).toBe(shown()));
  });

  it('does not let the last character set be unticked', () => {
    render(<PasswordGenerator />);
    for (const name of ['Lowercase (a–z)', 'Uppercase (A–Z)', 'Numbers (0–9)']) fireEvent.click(screen.getByLabelText(name));
    expect(screen.getByLabelText('Symbols (!@#…)')).toHaveProperty('disabled', true);
  });
});

describe('Your links: answers', () => {
  async function showAnswer() {
    const keys = await createRequestKeys();
    rememberRequest({ token: 'tok', ownerToken: keys.ownerToken, privateKey: keys.privateKey, label: 'Gate code', createdAt: Date.now(), expiresAt: Date.now() + DAY });
    const sealed = await sealAnswer('1234#', keys.publicKey);
    mockApi({
      '/api/status': () => [200, { secrets: [], requests: [{ token: 'tok', state: 'answered', answeredAt: Date.now() }] }],
      '/api/requests/tok/answer': () => [200, sealed],
    });
    render(<Outbox />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show answer' }));
    await screen.findByText('1234#');
  }

  it('offers a Copy button for a shown answer', async () => {
    await showAnswer();
    expect(screen.getByRole('button', { name: 'Copy answer' })).toBeTruthy();
  });

  it('asks before removing a row whose answer can only be seen once', async () => {
    await showAnswer();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Remove from list' }));
    expect(window.confirm).toHaveBeenCalled();
    expect(listRequests()).toHaveLength(1);
  });

  it('explains an answer that was already shown', async () => {
    rememberRequest({ token: 'o', ownerToken: 'o'.repeat(43), privateKey: {}, label: 'Ask', createdAt: 0, expiresAt: Date.now() + DAY });
    mockApi({ '/api/status': () => [200, { secrets: [], requests: [{ token: 'o', state: 'opened' }] }] });
    render(<Outbox />);
    expect(await screen.findByText(/shown once and is now deleted/)).toBeTruthy();
  });
});

describe('creating a secret', () => {
  function mockCreate() {
    return mockApi({
      '/api/secrets': () => [200, { url: 'http://x/secret/abc', id: 'abc', destroyToken: 'd'.repeat(43) }],
      '/api/secrets/abc/destroy': () => [200, { destroyed: true }],
    });
  }

  it('refreshes "Your links" after deleting the new secret', async () => {
    mockCreate();
    const heard = vi.fn();
    window.addEventListener(OUTBOX_EVENT, heard);
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete this link' }));
    await screen.findByText(/Message deleted/);
    expect(heard).toHaveBeenCalledTimes(2); // once for the new link, once for the delete
    window.removeEventListener(OUTBOX_EVENT, heard);
  });

  it('folds the options and resets the expiry after a link is made', async () => {
    mockCreate();
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    fireEvent.change(screen.getByLabelText('Delete if not opened within'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    await screen.findByRole('button', { name: 'Delete this link' });
    fireEvent.click(screen.getByRole('button', { name: /Send another secret/ }));
    expect(screen.getByRole('button', { name: 'More options' }).getAttribute('aria-expanded')).toBe('false');
    expect((screen.getByLabelText('Delete if not opened within') as HTMLSelectElement).value).toBe('24');
  });

  it('puts the new link first: the empty form steps aside until "Send another secret"', async () => {
    mockCreate();
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    await screen.findByRole('heading', { name: /Your link is ready/ });
    expect(screen.queryByLabelText('Your secret')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Create secret link' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy link' }).className).toBe('copy-main');

    fireEvent.click(screen.getByRole('button', { name: /Send another secret/ }));
    expect((screen.getByLabelText('Your secret') as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByRole('heading', { name: /Your link is ready/ })).toBeNull();
  });

  it('says when the new link will be deleted if nobody opens it', async () => {
    mockCreate();
    const now = new Date(2027, 0, 4, 14, 5).getTime();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.change(screen.getByLabelText('Delete if not opened within'), { target: { value: '168' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    const deadline = new Date(now + 168 * 3600_000).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    expect(await screen.findByText(new RegExp(`not opened by ${deadline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))).toBeTruthy();
    vi.restoreAllMocks();
  });

  it('offers to email the new link from the sender\'s own mail app', async () => {
    mockCreate();
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    const email = await screen.findByRole('link', { name: 'Email link' });
    const href = email.getAttribute('href')!;
    expect(href.startsWith('mailto:?subject=')).toBe(true);
    const body = new URLSearchParams(href.slice('mailto:?'.length)).get('body')!;
    expect(body).toContain('http://x/secret/');
    expect(body).toMatch(/opens once/);
  });

  it('offers starters that lay out a Wi-Fi or login message, and refuses one sent unfilled', () => {
    const fetcher = mockCreate();
    render(<SecretCreateForm />);
    const box = screen.getByLabelText('Your secret') as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole('button', { name: 'Wi-Fi' }));
    expect(box.value).toBe('Wi-Fi: \nPassword: ');
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    expect(screen.getByText(/Fill in the template first/)).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    expect(box.value).toBe('Site: \nUser: \nPassword: ');
  });

  it('hides the starters once something is written', () => {
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'x' } });
    expect(screen.queryByRole('button', { name: 'Wi-Fi' })).toBeNull();
  });

  it('keeps the new link to one line and sets Delete apart from "Send another secret"', async () => {
    mockCreate();
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    await screen.findByRole('heading', { name: /Your link is ready/ });
    expect(document.querySelector('.link-ready .code')!.className).toContain('code-one-line');
    expect(screen.getByRole('button', { name: /Send another secret/ }).className).toBe('secondary');
    const del = screen.getByRole('button', { name: 'Delete this link' });
    expect(del.className).toBe('text-quiet');
    expect(del.closest('.link-ready-footer')).toBeTruthy();
  });

  it('refuses a template sent unchanged', () => {
    const fetcher = mockCreate();
    render(<SecretCreateForm initial={{ text: 'The door code is ', title: 'Door code', template: true }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    expect(screen.getByText(/Fill in the template first/)).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('a pre-filled value that is not a template', () => {
  it('is sent as it is (the password generator hands over a finished password)', async () => {
    const fetcher = mockApi({ '/api/secrets': () => [200, { url: 'http://x/secret/abc', id: 'abc', destroyToken: 'd'.repeat(43) }] });
    render(<SecretCreateForm initial={{ text: 'Xy7!pass', title: 'Password' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    await screen.findByRole('button', { name: 'Delete this link' });
    expect(fetcher).toHaveBeenCalled();
  });
});

describe('a link that no longer works', () => {
  it('shows a dead end instead of a disabled button', async () => {
    mockApi({ '/api/retrieve/abc': () => [410, { error: 'Secret already opened or destroyed' }] });
    render(<SecretReader id="abc" />);
    expect(await screen.findByText(/Ask the sender for a new link/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Show the message/ })).toBeNull();
    expect(screen.queryByText(/asked to confirm/)).toBeNull();
  });
});

describe('phone menu', () => {
  it('closes when tapping outside it', () => {
    render(<SiteHeader width="narrow" />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(menu);
    fireEvent.pointerDown(document.body);
    expect(menu.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('tabs', () => {
  it('move with the arrow keys', () => {
    render(<SendBox />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Send a secret' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Ask for one' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('architecture page', () => {
  it('shows #k and #pk as code, documents Passphrase v2 and Sealed requests, and leaves no raw backticks', () => {
    const { container } = render(<ArchitectureMap />);
    expect(container.textContent).not.toContain('`');
    expect(within(container).getAllByText('#k', { selector: 'code' }).length).toBeGreaterThan(0);
    expect(within(container).getAllByText('#pk', { selector: 'code' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Passphrase v2 (no offline oracle)')).toBeTruthy();
    expect(screen.getByText('Sealed requests (public-key return)')).toBeTruthy();
  });
});

describe('JsonLd', () => {
  it('escapes < so script-closing sequences cannot break out of application/ld+json', () => {
    const { container } = render(<JsonLd data={{ text: '</script><script>alert(1)</script>' }} />);
    const script = container.querySelector('script[type="application/ld+json"]')!;
    expect(script.innerHTML).not.toContain('</script>');
    expect(script.innerHTML).toContain('\\u003c/script>');
  });
});

describe('UX and clipboard polish', () => {
  it('refuses a /secret/:id link missing #k upfront, and recovers on hashchange', async () => {
    const fetcher = mockApi({
      '/api/retrieve/abc': () => [200, { passphraseRequired: false, passphraseSalt: null, note: 'Door' }],
    });
    window.history.replaceState(null, '', '/secret/abc');
    render(<SecretReaderFromPath />);
    expect(await screen.findByText('This link is incomplete')).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();

    await act(async () => {
      window.history.replaceState(null, '', '/secret/abc#k=somekey');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByText('Door')).toBeTruthy();
  });

  it('recovers a truncated /request/:token link when #pk arrives via hashchange', async () => {
    const keys = await createRequestKeys();
    mockApi({
      '/api/requests/tok': () => [200, { state: 'open', label: 'Gate code', note: null, expiresAt: new Date(Date.now() + DAY).toISOString(), sealed: true }],
    });
    window.history.replaceState(null, '', '/request/tok');
    render(<RequestPageContent />);
    expect(await screen.findByRole('heading', { name: 'This link is incomplete' })).toBeTruthy();

    await act(async () => {
      window.history.replaceState(null, '', `/request/tok#pk=${encodeURIComponent(keys.publicKey)}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByLabelText('Your answer')).toBeTruthy();
  });

  it('disables browser password autofill and opens via Enter key on passphrase input', async () => {
    const proof = await createPassphraseProof('secret-pass');
    const encrypted = await createSecretMaterial('hello-enter', proof.keyMask);
    window.history.replaceState(null, '', `/secret/abc#k=${encodeURIComponent(encrypted.keyFragment)}`);
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return { status: 200, ok: true, json: async () => ({ ciphertext: encrypted.ciphertext, iv: encrypted.iv, note: null }) };
      }
      return { status: 200, ok: true, json: async () => ({ passphraseRequired: true, passphraseSalt: proof.salt, note: null }) };
    }));
    render(<SecretReader id="abc" />);
    const input = await screen.findByLabelText('Enter the password they gave you');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.hasAttribute('data-1p-ignore')).toBe(true);

    fireEvent.change(input, { target: { value: 'secret-pass' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('button', { name: /Tap again to open/ })).toBeTruthy();
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText('hello-enter')).toBeTruthy();
  });

  it('refuses secrets and answers over the 64 KB limit before encrypting or uploading', () => {
    const fetcher = mockApi({});
    const tooBig = 'x'.repeat(MAX_SECRET_BYTES + 1);
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: tooBig } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    expect(screen.getByText(/over the 64 KB limit/)).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refuses whitespace-only request answers without burning the request link', () => {
    const fetcher = mockApi({});
    render(<RequestSubmitForm token="tok" label="Gate code" note={null} expired={false} expiresAt={new Date(Date.now() + DAY).toISOString()} />);
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: '   \n  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send privately' }));
    expect(screen.getByText('Write your answer first.')).toBeTruthy();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('shows a helpful fallback message instead of an unhandled rejection when clipboard fails', async () => {
    mockApi({ '/api/secrets': () => [200, { url: 'http://x/secret/abc', id: 'abc', destroyToken: 'd'.repeat(64) }] });
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText(/Could not copy automatically/)).toBeTruthy();
  });

  it('lets the requester cancel a newly created request link right from the form', async () => {
    const fetcher = mockApi({
      '/api/requests': () => [200, { requestUrl: 'http://x/request/tok', token: 'tok' }],
      '/api/requests/tok/destroy': () => [200, { destroyed: true }],
    });
    const heard = vi.fn();
    window.addEventListener(OUTBOX_EVENT, heard);
    render(<SecretRequestForm />);
    fireEvent.change(screen.getByLabelText('What are you asking for?'), { target: { value: 'Gate code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create request link' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByText('Request cancelled. The link no longer works.')).toBeTruthy();
    expect(fetcher.mock.calls.some(([url]) => url === '/api/requests/tok/destroy')).toBe(true);
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(OUTBOX_EVENT, heard);
  });

  it('toggles an inline SVG QR code and collapses it when a new link is created', async () => {
    let count = 0;
    mockApi({
      '/api/secrets': () => [200, { url: `http://x/secret/s${++count}`, id: `s${count}`, destroyToken: 'd'.repeat(64) }],
    });
    render(<SecretCreateForm />);
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'wifi-pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));

    const qrBtn = await screen.findByRole('button', { name: 'QR code' });
    expect(qrBtn.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('img', { name: 'QR code for this link' })).toBeNull();

    fireEvent.click(qrBtn);
    expect(qrBtn.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('img', { name: 'QR code for this link' })).toBeTruthy();

    // Creating a second secret resets the QR panel back to collapsed.
    fireEvent.click(screen.getByRole('button', { name: /Send another secret/ }));
    fireEvent.change(screen.getByLabelText('Your secret'), { target: { value: 'second-pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'QR code' }).getAttribute('aria-expanded')).toBe('false'));
    expect(screen.queryByRole('img', { name: 'QR code for this link' })).toBeNull();
  });

  it('uses navigator.share when supported and ignores user-cancelled share sheets', async () => {
    mockApi({ '/api/secrets': () => [200, { url: 'http://x/secret/abc', id: 'abc', destroyToken: 'd'.repeat(64) }] });
    const shareSpy = vi.fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error('cancelled'), { name: 'AbortError' }))
      .mockRejectedValueOnce(new Error('failed'));
    Object.assign(navigator, { share: shareSpy });

    render(<SecretCreateForm initial={{ text: '4821', title: 'Door code' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Create secret link' }));
    const shareBtn = await screen.findByRole('button', { name: 'Share link' });

    fireEvent.click(shareBtn);
    await waitFor(() => expect(shareSpy).toHaveBeenCalledTimes(1));
    expect(shareSpy.mock.calls[0][0]).toMatchObject({
      title: 'Door code',
      url: expect.stringMatching(/^http:\/\/x\/secret\/abc#k=/),
    });

    // User dismissing the native sheet (AbortError) shows no error.
    fireEvent.click(shareBtn);
    await waitFor(() => expect(shareSpy).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Could not open the share menu/)).toBeNull();

    // A genuine failure offers a helpful fallback.
    fireEvent.click(shareBtn);
    expect(await screen.findByText(/Could not open the share menu/)).toBeTruthy();
  });

  it('includes QR code support in the secret-sharing tools comparison table', () => {
    render(<OTSAlternativesPage />);
    expect(screen.getByRole('columnheader', { name: 'QR code' })).toBeTruthy();
    expect(screen.getByText('✓ + share sheet')).toBeTruthy();
  });
});
