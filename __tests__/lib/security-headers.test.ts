import { describe, expect, it } from 'vitest';
import { renderHeadersFile, securityHeaders } from '@/lib/security-headers';

describe('security headers', () => {
  it('keeps unsafe-eval out of production', () => {
    expect(securityHeaders()['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(securityHeaders({ dev: true })['Content-Security-Policy']).toContain('unsafe-eval');
  });

  it('lets the browser connect only to this site', () => {
    expect(securityHeaders()['Content-Security-Policy']).toContain("connect-src 'self';");
  });

  it('writes one rule covering every path', () => {
    const lines = renderHeadersFile().trim().split('\n');
    expect(lines[0]).toBe('/*');
    expect(lines).toHaveLength(1 + Object.keys(securityHeaders()).length);
    expect(lines.slice(1).every((line) => /^ {2}[A-Za-z-]+: \S/.test(line))).toBe(true);
  });
});
