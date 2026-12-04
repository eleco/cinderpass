// Per-client request limits, counted by Cloudflare's rate-limiting binding: counters live in
// Cloudflare's memory at each location, so rejected requests never reach Upstash.
// Counts are approximate and per location; the store's own guarantees (one-time burn,
// passphrase lockout) do not depend on them.

export type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

// One binding per allowance, each per 60 seconds (see wrangler.jsonc "ratelimits").
export type RateLimiters = {
  RATE_LIMIT_10: RateLimiter;
  RATE_LIMIT_20: RateLimiter;
  RATE_LIMIT_30: RateLimiter;
};

export async function checkRateLimit(limiter: RateLimiter, key: string): Promise<boolean> {
  try {
    return (await limiter.limit({ key })).success;
  } catch (error) {
    // Fail open: a limiter outage should not take the API down with it.
    console.error('[ratelimit]', error);
    return true;
  }
}

export function getIp(request: Request): string {
  // Cloudflare sets CF-Connecting-IP at its edge and overwrites any client-supplied value.
  // Other forwarding headers are client-controlled there, so they are not consulted.
  return request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

export function rateLimitResponse() {
  return Response.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
}
