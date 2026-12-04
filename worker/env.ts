import type { RateLimiters } from '@/lib/ratelimit';

// Bindings declared in wrangler.jsonc. Vars and secrets (APP_URL, KV_REST_API_*) are read
// from process.env, which nodejs_compat populates.
export type Env = RateLimiters & {
  ASSETS: { fetch(request: Request | string): Promise<Response> };
};
