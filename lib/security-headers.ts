// Security headers for every response. Static files get them from the generated
// _headers file (scripts/write-headers.mts); the Worker applies them to the responses it
// produces itself, which Cloudflare's _headers rules do not cover.
// No imports, so the build script can load this file directly with Node.

export function securityHeaders(options: { dev?: boolean } = {}) {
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
      // The browser talks only to this site: no third-party scripts, trackers or analytics.
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  };
}

// Cloudflare _headers format: a path pattern, then indented "Name: value" lines.
export function renderHeadersFile(headers: Record<string, string> = securityHeaders()): string {
  return ['/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n') + '\n';
}
