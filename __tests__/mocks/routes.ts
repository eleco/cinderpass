import * as api from '@/worker/api';
import type { Env } from '@/worker/env';

// Rate limiting is mocked in the API tests; these bindings only satisfy the type.
const allow = { limit: async () => ({ success: true }) };
export const testEnv: Env = {
  ASSETS: { fetch: async () => new Response('asset') },
  RATE_LIMIT_10: allow, RATE_LIMIT_20: allow, RATE_LIMIT_30: allow,
};

// Adapters with the old Next.js route-handler signature, so the API tests exercise the
// Worker handlers unchanged. Routing itself is covered in __tests__/worker/router.test.ts.
type Ctx<K extends string> = { params: Promise<Record<K, string>> };

const withParam = <K extends string>(key: K, handler: api.Handler) =>
  async (request: Request, ctx: Ctx<K>) => handler(request, (await ctx.params)[key], testEnv);

export const secrets = { POST: (request: Request) => api.createSecretHandler(request, '', testEnv) };
export const destroy = { POST: withParam('id', api.destroySecretHandler) };
export const retrieve = { GET: withParam('id', api.secretMetadataHandler), POST: withParam('id', api.revealSecretHandler) };
export const requests = { POST: (request: Request) => api.createRequestHandler(request, '', testEnv) };
export const requestInfo = { GET: withParam('token', api.requestMetadataHandler) };
export const submit = { POST: withParam('token', api.submitToRequestHandler) };
export const answer = { POST: withParam('token', api.openAnswerHandler) };
export const requestDestroy = { POST: withParam('token', api.destroyRequestHandler) };
export const status = { POST: (request: Request) => api.statusHandler(request, '', testEnv) };
