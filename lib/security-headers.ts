// Security headers for every response. Static files get them from the generated
// _headers file (scripts/write-headers.mts); the Worker applies them to the responses it
// produces itself, which Cloudflare's _headers rules do not cover.
// No imports, so the build script can load this file directly with Node.

export type HeaderRule = { source: string; headers: Record<string, string> };

export function securityHeaders(options: { dev?: boolean; collectorOrigin?: string | null } = {}) {
  const connect = options.collectorOrigin ? `connect-src 'self' ${options.collectorOrigin}` : "connect-src 'self'";
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'Content-Security-Policy': [
      "default-src 'self'",
      // React dev tools need unsafe-eval; production never uses it. Next's static export
      // bootstraps with inline scripts, hence 'unsafe-inline'.
      options.dev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
      // next/font self-hosts the Google fonts, so no external font origins are needed.
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data:",
      connect,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  };
}

// External collection is permitted only on the explicit informational allowlist.
// The root, secret and request pages retain connect-src 'self'.
export function headerRules(informationalPaths: readonly string[], collectorOrigin: string | null): HeaderRule[] {
  const rules: HeaderRule[] = [{ source: '/*', headers: securityHeaders() }];
  if (collectorOrigin) {
    const csp = securityHeaders({ collectorOrigin })['Content-Security-Policy'];
    for (const source of informationalPaths) {
      // Detach first: Cloudflare joins repeated headers with commas.
      rules.push({ source, headers: { '! Content-Security-Policy': '', 'Content-Security-Policy': csp } });
    }
  }
  return rules;
}

export function renderHeadersFile(rules: HeaderRule[]): string {
  return rules.map(({ source, headers }) => [
    source,
    ...Object.entries(headers).map(([name, value]) => (name.startsWith('! ') ? `  ${name}` : `  ${name}: ${value}`)),
  ].join('\n')).join('\n\n') + '\n';
}
