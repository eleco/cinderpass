import { getRedis } from './redis';

// Fixed-window limiter shared by every Worker isolate. An in-memory limiter would be
// per-isolate on Cloudflare and so would limit almost nothing.
const INCR = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return n
`;

export async function checkRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  try {
    const count = await getRedis().eval<string[], number>(INCR, [`ratelimit:${key}`], [String(windowMs)]);
    return Number(count) <= limit;
  } catch (error) {
    // Fail open: the limiter guards against abuse, and the store itself
    // (one-time burn, passphrase lockout) does not depend on it.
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
