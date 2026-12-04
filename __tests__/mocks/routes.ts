import * as api from '@/worker/api';

// Adapters with the old Next.js route-handler signature, so the API tests exercise the
// Worker handlers unchanged. Routing itself is covered in __tests__/worker/router.test.ts.
type Ctx<K extends string> = { params: Promise<Record<K, string>> };

const withParam = <K extends string>(key: K, handler: (request: Request, param: string) => Promise<Response>) =>
  async (request: Request, ctx: Ctx<K>) => handler(request, (await ctx.params)[key]);

export const secrets = { POST: (request: Request) => api.createSecretHandler(request, '') };
export const destroy = { POST: withParam('id', api.destroySecretHandler) };
export const retrieve = { GET: withParam('id', api.secretMetadataHandler), POST: withParam('id', api.revealSecretHandler) };
export const requests = { POST: (request: Request) => api.createRequestHandler(request, '') };
export const requestInfo = { GET: withParam('token', api.requestMetadataHandler) };
export const submit = { POST: withParam('token', api.submitToRequestHandler) };
