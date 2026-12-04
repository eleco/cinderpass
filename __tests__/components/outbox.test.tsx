// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Outbox } from '@/components/Outbox';
import { listRequests, listSent, rememberRequest, rememberSent } from '@/lib/outbox';
import { createRequestKeys, sealAnswer } from '@/lib/sealed';

const DAY = 24 * 3600_000;
const TOKEN = 'ab'.repeat(32);

function remember(id: string, title: string) {
  rememberSent({ id, destroyToken: TOKEN, title, createdAt: Date.now(), expiresAt: Date.now() + DAY });
}

// Routes fetch by path; each handler returns [status, body].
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

const statusOf = (secrets: unknown[], requests: unknown[] = []) => ({ '/api/status': () => [200, { secrets, requests }] as [number, unknown] });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('Your links', () => {
  it('shows nothing when this browser made no links', () => {
    const fetcher = mockApi({});
    const { container } = render(<Outbox />);
    expect(container.innerHTML).toBe('');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('describes each state of a sent link', async () => {
    const at = new Date(2026, 11, 4, 14, 32).getTime();
    for (const [id, title] of [['a', 'Opened one'], ['b', 'Waiting one'], ['c', 'Guessed one'], ['d', 'Locked one'], ['e', 'Expired one'], ['f', 'Deleted one'], ['g', 'Old one']]) remember(id, title);
    const fetcher = mockApi(statusOf([
      { id: 'a', state: 'opened', at },
      { id: 'b', state: 'waiting', expiresAt: at, attempts: 0 },
      { id: 'c', state: 'waiting', expiresAt: at, attempts: 2 },
      { id: 'd', state: 'locked', attempts: 5 },
      { id: 'e', state: 'expired', at },
      { id: 'f', state: 'destroyed', at },
      { id: 'g', state: 'unknown' },
    ]));
    render(<Outbox />);
    const row = (title: string) => screen.getByText(title).closest('[data-testid="outbox-secret"]') as HTMLElement;

    await waitFor(() => expect(row('Opened one').textContent).toMatch(/Opened .*:32/));
    expect(row('Waiting one').textContent).toContain('Not opened yet');
    expect(row('Waiting one').textContent).not.toContain('wrong');
    expect(row('Guessed one').textContent).toContain('2 wrong password tries');
    expect(row('Locked one').textContent).toContain('Locked after 5 wrong passwords');
    expect(row('Expired one').textContent).toContain('Expired without being opened');
    expect(row('Deleted one').textContent).toContain('Deleted by you');
    expect(row('Old one').textContent).toContain('No longer tracked');

    // Only unopened links can be deleted.
    expect(within(row('Waiting one')).queryByRole('button', { name: 'Delete' })).not.toBeNull();
    expect(within(row('Locked one')).queryByRole('button', { name: 'Delete' })).not.toBeNull();
    expect(within(row('Opened one')).queryByRole('button', { name: 'Delete' })).toBeNull();

    // The status check sends ids and delete tokens, nothing else.
    const body = JSON.parse(String(fetcher.mock.calls[0][1]!.body));
    expect(Object.keys(body.secrets[0]).sort()).toEqual(['destroyToken', 'id']);
  });

  it('deletes an unopened link and shows the result', async () => {
    remember('a', 'Door code');
    let deleted = false;
    const fetcher = mockApi({
      '/api/status': () => [200, { secrets: [deleted ? { id: 'a', state: 'destroyed', at: Date.now() } : { id: 'a', state: 'waiting', expiresAt: Date.now() + DAY, attempts: 0 }], requests: [] }],
      '/api/secrets/a/destroy': (body) => { deleted = body.destroyToken === TOKEN; return [200, { destroyed: true }]; },
    });
    render(<Outbox />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByText(/Deleted by you/)).toBeTruthy());
    expect(deleted).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url === '/api/secrets/a/destroy')).toBe(true);
  });

  it('says so when a delete fails', async () => {
    remember('a', 'Door code');
    mockApi({
      '/api/status': () => [200, { secrets: [{ id: 'a', state: 'waiting', expiresAt: Date.now() + DAY, attempts: 0 }], requests: [] }],
      '/api/secrets/a/destroy': () => [410, { error: 'Secret already opened or destroyed' }],
    });
    render(<Outbox />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(/Could not delete it/)).toBeTruthy();
  });

  it('removes a link from the list without touching the server', async () => {
    remember('a', 'Door code');
    const fetcher = mockApi(statusOf([{ id: 'a', state: 'opened', at: Date.now() }]));
    render(<Outbox />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove from list' }));
    await waitFor(() => expect(screen.queryByText('Door code')).toBeNull());
    expect(listSent()).toEqual([]);
    expect(fetcher.mock.calls.every(([url]) => url === '/api/status')).toBe(true);
  });

  it('opens a sealed answer with the key kept in this browser', async () => {
    const keys = await createRequestKeys();
    rememberRequest({ token: 'tok', ownerToken: keys.ownerToken, privateKey: keys.privateKey, label: 'Gate code', createdAt: Date.now(), expiresAt: Date.now() + DAY });
    const sealed = await sealAnswer('1234#', keys.publicKey);
    mockApi({
      '/api/status': () => [200, { secrets: [], requests: [{ token: 'tok', state: 'answered', answeredAt: Date.now() }] }],
      '/api/requests/tok/answer': (body) => (body.ownerToken === keys.ownerToken ? [200, sealed] : [403, { error: 'no' }]),
    });
    document.title = 'Cinderpass';
    render(<Outbox />);
    expect(await screen.findByText(/Answer received/)).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('(1) Answer received · Cinderpass'));
    fireEvent.click(screen.getByRole('button', { name: 'Show answer' }));
    expect(await screen.findByText('1234#')).toBeTruthy();
  });

  it('describes a request waiting, opened, cancelled and expired', async () => {
    for (const token of ['w', 'o', 'd', 'x']) {
      rememberRequest({ token, ownerToken: 'o'.repeat(43), privateKey: {}, label: `Ask ${token}`, createdAt: 0, expiresAt: Date.now() + DAY });
    }
    mockApi(statusOf([], [
      { token: 'w', state: 'waiting', expiresAt: Date.now() + DAY },
      { token: 'o', state: 'opened' },
      { token: 'd', state: 'destroyed' },
      { token: 'x', state: 'expired' },
    ]));
    render(<Outbox />);
    expect(await screen.findByText(/Waiting for their answer/)).toBeTruthy();
    expect(screen.getByText(/shown once and is now deleted/)).toBeTruthy();
    expect(screen.getByText('Cancelled by you')).toBeTruthy();
    expect(screen.getByText('Expired without an answer')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show answer' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Cancel request' })).toHaveLength(1);
  });

  it('cancels a waiting request on the server, and warns before removing a waiting row locally', async () => {
    const ownerToken = 'o'.repeat(43);
    rememberRequest({ token: 'w', ownerToken, privateKey: {}, label: 'Gate code', createdAt: Date.now(), expiresAt: Date.now() + DAY });
    let cancelled = false;
    mockApi({
      '/api/status': () => [200, {
        secrets: [],
        requests: [cancelled ? { token: 'w', state: 'destroyed' } : { token: 'w', state: 'waiting', expiresAt: Date.now() + DAY }],
      }],
      '/api/requests/w/destroy': (body) => { cancelled = body.ownerToken === ownerToken; return [200, { destroyed: true }]; },
    });
    render(<Outbox />);
    await screen.findByText(/Waiting for their answer/);

    // Declining the confirmation keeps the waiting request and its private key in localStorage.
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Remove from list' }));
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('Cancel request'));
    expect(listRequests()).toHaveLength(1);

    // Cancelling closes it on the server; afterwards removing the closed row needs no prompt.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByText('Cancelled by you')).toBeTruthy();
    expect(cancelled).toBe(true);

    confirmSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Remove from list' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(listRequests()).toEqual([]);
  });

  it('shows the answer error when it cannot be opened', async () => {
    rememberRequest({ token: 'tok', ownerToken: 'o'.repeat(43), privateKey: {}, label: 'Gate code', createdAt: 0, expiresAt: Date.now() + DAY });
    mockApi({
      '/api/status': () => [200, { secrets: [], requests: [{ token: 'tok', state: 'answered', answeredAt: Date.now() }] }],
      '/api/requests/tok/answer': () => [410, { error: 'The answer was already opened' }],
    });
    render(<Outbox />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show answer' }));
    expect(await screen.findByText('The answer was already opened')).toBeTruthy();
  });
});
