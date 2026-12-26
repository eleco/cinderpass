import { describe, expect, it } from 'vitest';
import { assetProblem, staticAssetUrls } from '@/lib/asset-check';

const site = 'https://www.cinderpass.com/';

describe('staticAssetUrls', () => {
  it('finds the scripts and stylesheets a page loads from the build output', () => {
    const html = `<link rel="stylesheet" href="/_next/static/css/abc.css"/>
      <script src="/_next/static/chunks/0a1b.js" async=""></script>
      <link rel="preload" as="script" href="/_next/static/chunks/main-9f.js"/>
      <script src="https://other.example/_next/static/chunks/x.js"></script>
      <img src="/logo.png"/>`;
    expect(staticAssetUrls(html, site)).toEqual([
      'https://www.cinderpass.com/_next/static/css/abc.css',
      'https://www.cinderpass.com/_next/static/chunks/0a1b.js',
      'https://www.cinderpass.com/_next/static/chunks/main-9f.js',
    ]);
  });

  it('lists each file once', () => {
    const html = '<script src="/_next/static/chunks/a.js"></script><link href="/_next/static/chunks/a.js"/>';
    expect(staticAssetUrls(html, site)).toEqual(['https://www.cinderpass.com/_next/static/chunks/a.js']);
  });

  it('skips fonts and images, which do not break the page when late', () => {
    const html = '<link rel="preload" href="/_next/static/media/font.woff2"/><img src="/_next/static/media/a.png"/>';
    expect(staticAssetUrls(html, site)).toEqual([]);
  });
});

describe('assetProblem', () => {
  it('accepts a script served as JavaScript and a stylesheet served as CSS', () => {
    expect(assetProblem('https://x/_next/static/chunks/a.js', 200, 'application/javascript; charset=utf-8')).toBe('');
    expect(assetProblem('https://x/_next/static/chunks/a.js', 200, 'text/javascript')).toBe('');
    expect(assetProblem('https://x/_next/static/css/a.css', 200, 'text/css; charset=utf-8')).toBe('');
  });

  it('reports a missing file, which Cloudflare answers with the 404 page', () => {
    expect(assetProblem('https://x/_next/static/chunks/a.js', 404, 'text/html')).toBe('404 text/html');
  });

  it('reports a script served as a web page even with status 200', () => {
    expect(assetProblem('https://x/_next/static/chunks/a.js', 200, 'text/html')).toBe('200 text/html');
  });

  it('reports a stylesheet served with the wrong type', () => {
    expect(assetProblem('https://x/_next/static/css/a.css', 200, 'text/plain')).toBe('200 text/plain');
  });
});
