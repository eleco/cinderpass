import { afterEach, describe, expect, it, vi } from 'vitest';

// In-memory stand-in for the Lua INCR/PEXPIRE script; the real script runs in
// __tests__/integration when TEST_REDIS_URL is set.
const counters = new Map<string, { n: number; until: number }>();
const evalMock = vi.fn(async (_script: string, [key]: string[], [windowMs]: string[]) => {
  const now = Date.now();
  const entry = counters.get(key);
  if (!entry || entry.until <= now) { counters.set(key, { n: 1, until: now + Number(windowMs) }); return 1; }
  return ++entry.n;
});
vi.mock('@/lib/redis', () => ({ getRedis: () => ({ eval: evalMock }) }));

import { checkRateLimit, getIp } from '@/lib/ratelimit';

afterEach(() => { vi.useRealTimers(); counters.clear(); evalMock.mockClear(); });

describe('checkRateLimit', () => {
  it('allows requests up to the limit and blocks the next one', async () => {
    for (let i = 0; i < 5; i++) expect(await checkRateLimit('k', 5, 60_000)).toBe(true);
    expect(await checkRateLimit('k', 5, 60_000)).toBe(false);
  });

  it('namespaces keys and passes the window to Redis', async () => {
    await checkRateLimit('secrets:1.2.3.4', 5, 1234);
    expect(evalMock).toHaveBeenCalledWith(expect.any(String), ['ratelimit:secrets:1.2.3.4'], ['1234']);
  });

  it('allows requests again after the window expires', async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 3; i++) await checkRateLimit('w', 3, 1000);
    expect(await checkRateLimit('w', 3, 1000)).toBe(false);
    vi.advanceTimersByTime(1001);
    expect(await checkRateLimit('w', 3, 1000)).toBe(true);
  });

  it('uses separate counters per key', async () => {
    for (let i = 0; i < 3; i++) await checkRateLimit('a', 3, 60_000);
    expect(await checkRateLimit('a', 3, 60_000)).toBe(false);
    expect(await checkRateLimit('b', 3, 60_000)).toBe(true);
  });

  it('fails open when Redis is unavailable', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    evalMock.mockRejectedValueOnce(new Error('down'));
    expect(await checkRateLimit('x', 1, 60_000)).toBe(true);
    spy.mockRestore();
  });
});

describe('getIp', () => {
  it('uses the Cloudflare connecting IP', () => {
    const req = new Request('http://localhost/', { headers: { 'cf-connecting-ip': '203.0.113.7' } });
    expect(getIp(req)).toBe('203.0.113.7');
  });

  it('ignores client-controlled forwarding headers', () => {
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8', 'do-connecting-ip': '9.9.9.9' },
    });
    expect(getIp(req)).toBe('unknown');
  });
});
