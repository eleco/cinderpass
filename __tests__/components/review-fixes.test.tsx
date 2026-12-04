// @vitest-environment jsdom
// Behaviours found missing by the post-launch review of the redesign.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PasswordGenerator } from '@/components/PasswordGenerator';
import { Outbox } from '@/components/Outbox';
import { SecretCreateForm, SecretReader } from '@/components/forms';
import { SiteHeader } from '@/components/SiteHeader';
import { SendBox } from '@/components/SendBox';
import { ArchitectureMap } from '@/components/ArchitectureMap';
import { OUTBOX_EVENT, listRequests, rememberRequest } from '@/lib/outbox';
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

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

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
    fireEvent.click(await screen.findByRole('button', { name: 'Delete message' }));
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
    await screen.findByRole('button', { name: 'Delete message' });
    expect(screen.getByRole('button', { name: 'More options' }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect((screen.getByLabelText('Delete if not opened within') as HTMLSelectElement).value).toBe('24');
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
    await screen.findByRole('button', { name: 'Delete message' });
    expect(fetcher).toHaveBeenCalled();
  });
});

describe('a link that no longer works', () => {
  it('shows a dead end instead of a disabled button', async () => {
    mockApi({ '/api/retrieve/abc': () => [410, { error: 'Secret already opened or destroyed' }] });
    render(<SecretReader id="abc" />);
    expect(await screen.findByText(/Ask the sender for a new link/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Show the message/ })).toBeNull();
    expect(screen.queryByText(/Tap twice/)).toBeNull();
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
  it('shows #k as code, not with markdown backticks', () => {
    const { container } = render(<ArchitectureMap />);
    expect(container.textContent).not.toContain('`');
    expect(within(container).getAllByText('#k', { selector: 'code' }).length).toBeGreaterThan(0);
  });
});
