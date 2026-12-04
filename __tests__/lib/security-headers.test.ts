import { describe, expect, it } from 'vitest';
import { headerRules, renderHeadersFile, securityHeaders } from '@/lib/security-headers';

describe('security headers', () => {
  it('keeps unsafe-eval out of production', () => {
    expect(securityHeaders()['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(securityHeaders({ dev: true })['Content-Security-Policy']).toContain('unsafe-eval');
  });

  it('only allows the analytics collector on informational paths', () => {
    const file = renderHeadersFile(headerRules(['/faq'], 'https://stats.example'));
    const [all, faq] = file.trim().split('\n\n');
    expect(all.startsWith('/*\n')).toBe(true);
    expect(all).not.toContain('stats.example');
    // Detach the global CSP first: Cloudflare would otherwise join both values with a comma.
    expect(faq).toBe([
      '/faq',
      '  ! Content-Security-Policy',
      `  Content-Security-Policy: ${securityHeaders({ collectorOrigin: 'https://stats.example' })['Content-Security-Policy']}`,
    ].join('\n'));
  });

  it('writes a single rule without analytics', () => {
    expect(renderHeadersFile(headerRules(['/faq'], null)).trim().split('\n\n')).toHaveLength(1);
  });
});
