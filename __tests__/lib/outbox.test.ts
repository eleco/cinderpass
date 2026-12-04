// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  forgetRequest, forgetSent, listRequests, listSent, OUTBOX_EVENT, rememberRequest, rememberSent, type SentEntry,
} from '@/lib/outbox';

const DAY = 24 * 3600_000;
const sent = (id: string, overrides: Partial<SentEntry> = {}): SentEntry => ({
  id, destroyToken: 'ab'.repeat(32), title: `Secret ${id}`, createdAt: Date.now(), expiresAt: Date.now() + DAY, ...overrides,
});

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

describe('outbox', () => {
  it('remembers sent links newest first, without duplicates', () => {
    rememberSent(sent('a'));
    rememberSent(sent('b'));
    rememberSent(sent('a', { title: 'again' }));
    expect(listSent().map((e) => [e.id, e.title])).toEqual([['a', 'again'], ['b', 'Secret b']]);
  });

  it('never stores anything but the id, delete token, title and times', () => {
    rememberSent(sent('a'));
    expect(Object.keys(JSON.parse(localStorage.getItem('cinderpass:sent')!)[0]).sort())
      .toEqual(['createdAt', 'destroyToken', 'expiresAt', 'id', 'title']);
  });

  it('keeps at most 25 entries', () => {
    for (let i = 0; i < 30; i++) rememberSent(sent(`s${i}`));
    expect(listSent()).toHaveLength(25);
    expect(listSent()[0].id).toBe('s29');
  });

  it('drops entries two weeks past their expiry', () => {
    rememberSent(sent('old', { expiresAt: Date.now() - 15 * DAY }));
    rememberSent(sent('recent', { expiresAt: Date.now() - 2 * DAY }));
    expect(listSent().map((e) => e.id)).toEqual(['recent']);
  });

  it('forgets an entry', () => {
    rememberSent(sent('a'));
    rememberSent(sent('b'));
    forgetSent('a');
    expect(listSent().map((e) => e.id)).toEqual(['b']);
  });

  it('keeps requests separately', () => {
    rememberRequest({ token: 't', ownerToken: 'o', privateKey: { kty: 'EC' }, label: 'Gate', createdAt: 0, expiresAt: Date.now() + DAY });
    expect(listRequests()).toHaveLength(1);
    expect(listSent()).toHaveLength(0);
    forgetRequest('t');
    expect(listRequests()).toHaveLength(0);
  });

  it('tells the page when the list changes', () => {
    const listener = vi.fn();
    window.addEventListener(OUTBOX_EVENT, listener);
    rememberSent(sent('a'));
    forgetSent('a');
    window.removeEventListener(OUTBOX_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('treats corrupted storage as empty', () => {
    localStorage.setItem('cinderpass:sent', '{not json');
    expect(listSent()).toEqual([]);
    localStorage.setItem('cinderpass:sent', '{"a":1}');
    expect(listSent()).toEqual([]);
  });

  it('carries on when storage is full or blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    expect(() => rememberSent(sent('a'))).not.toThrow();
  });
});
