import { securityHeaders } from '@/lib/security-headers';
import {
  createRequestHandler, createSecretHandler, destroyRequestHandler, destroySecretHandler, openAnswerHandler, requestMetadataHandler,
  revealSecretHandler, secretMetadataHandler, statusHandler, submitToRequestHandler, type Handler,
} from './api';
import type { Env } from './env';

export type { Env };

// Everything else on the site is a static file served by Cloudflare without invoking this
// Worker. It runs first only for the paths listed in wrangler.jsonc's run_worker_first.

// Secret ids and request tokens are base64url (lib/utils.ts createToken).
const PARAM = '([A-Za-z0-9_-]{1,64})';

const routes: { method: string; pattern: RegExp; handler: Handler }[] = [
  { method: 'POST', pattern: /^\/api\/secrets$/, handler: createSecretHandler },
  { method: 'POST', pattern: new RegExp(`^/api/secrets/${PARAM}/destroy$`), handler: destroySecretHandler },
  { method: 'GET', pattern: new RegExp(`^/api/retrieve/${PARAM}$`), handler: secretMetadataHandler },
  { method: 'POST', pattern: new RegExp(`^/api/retrieve/${PARAM}$`), handler: revealSecretHandler },
  { method: 'POST', pattern: /^\/api\/requests$/, handler: createRequestHandler },
  { method: 'GET', pattern: new RegExp(`^/api/requests/${PARAM}$`), handler: requestMetadataHandler },
  { method: 'POST', pattern: new RegExp(`^/api/requests/${PARAM}/submit$`), handler: submitToRequestHandler },
  { method: 'POST', pattern: new RegExp(`^/api/requests/${PARAM}/answer$`), handler: openAnswerHandler },
  { method: 'POST', pattern: new RegExp(`^/api/requests/${PARAM}/destroy$`), handler: destroyRequestHandler },
  { method: 'POST', pattern: /^\/api\/status$/, handler: statusHandler },
];

// /secret/<id> and /request/<token> all serve one static shell page that reads the
// id from the address bar.
const SHELLS: [RegExp, string][] = [
  [new RegExp(`^/secret/${PARAM}/?$`), '/secret'],
  [new RegExp(`^/request/${PARAM}/?$`), '/request'],
];

// Pages that moved: old address → new one, answered with a permanent redirect.
const MOVED: Record<string, string> = {
  '/one-time-secret-alternatives': '/secret-sharing-tools',
  '/one-time-secret-alternatives/': '/secret-sharing-tools',
};

function withSecurityHeaders(response: Response): Response {
  const headed = new Response(response.body, response);
  for (const [name, value] of Object.entries(securityHeaders())) headed.headers.set(name, value);
  return headed;
}

async function dispatch(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  const moved = MOVED[pathname];
  if (moved) return Response.redirect(new URL(moved + url.search, url).href, 301);

  if (pathname === '/api/version') {
    // Generated at build time by app/version.json/route.ts, alongside the footer's commit.
    return env.ASSETS.fetch(new URL('/version.json', url).href);
  }

  if (pathname.startsWith('/api/')) {
    let methodMismatch = false;
    for (const { method, pattern, handler } of routes) {
      const match = pattern.exec(pathname);
      if (!match) continue;
      if (request.method !== method) { methodMismatch = true; continue; }
      return handler(request, match[1] ?? '', env);
    }
    return methodMismatch
      ? Response.json({ error: 'Method not allowed' }, { status: 405 })
      : Response.json({ error: 'Not found' }, { status: 404 });
  }

  for (const [pattern, shell] of SHELLS) {
    if (pattern.test(pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const page = await env.ASSETS.fetch(new Request(new URL(shell, url), request));
      const response = new Response(page.body, page);
      // Links are single-use; nothing about them should be cached or indexed.
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Robots-Tag', 'noindex');
      return response;
    }
  }

  // Malformed /secret/... or /request/... paths: let the asset layer serve its 404.
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurityHeaders(await dispatch(request, env));
  },
};
