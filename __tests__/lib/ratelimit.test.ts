import { describe, expect, it, vi } from 'vitest';
import { checkRateLimit, getIp, type RateLimiter } from '@/lib/ratelimit';

// Stand-in for Cloudflare's rate-limiting binding: a fixed allowance per key.
function fakeLimiter(allowance: number) {
  const counts = new Map<string, number>();
  return {
    limit: vi.fn(async ({ key }: { key: string }) => {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return { success: n <= allowance };
    }),
  } satisfies RateLimiter;
}

describe('checkRateLimit', () => {
  it('allows requests up to the binding limit and blocks the next one', async () => {
    const limiter = fakeLimiter(3);
    for (let i = 0; i < 3; i++) expect(await checkRateLimit(limiter, 'k')).toBe(true);
    expect(await checkRateLimit(limiter, 'k')).toBe(false);
  });

  it('passes the key through, so endpoints and clients get separate counters', async () => {
    const limiter = fakeLimiter(1);
    expect(await checkRateLimit(limiter, 'secrets:1.2.3.4')).toBe(true);
    expect(await checkRateLimit(limiter, 'secrets:5.6.7.8')).toBe(true);
    expect(await checkRateLimit(limiter, 'reveal:1.2.3.4')).toBe(true);
    expect(limiter.limit).toHaveBeenCalledWith({ key: 'secrets:1.2.3.4' });
  });

  it('fails open when the binding throws', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const limiter: RateLimiter = { limit: async () => { throw new Error('unavailable'); } };
    expect(await checkRateLimit(limiter, 'x')).toBe(true);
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
