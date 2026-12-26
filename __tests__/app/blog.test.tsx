import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

describe('blog', () => {
  it('publishes the QR code post with its heading, a link to try it, and article data', async () => {
    const { default: Post } = await import('@/app/blog/share-a-password-with-a-qr-code/page');
    const html = renderToStaticMarkup(<Post />);
    expect(html).toContain('<h1>Share a password with a QR code that only works once</h1>');
    expect(html).toContain('href="/"');
    expect(html).toContain('"@type":"BlogPosting"');
    expect(html).not.toContain('—'); // no em dashes in the copy
  });

  it('lists every post on the blog index', async () => {
    const { default: Index } = await import('@/app/blog/page');
    const { POSTS } = await import('@/lib/blog');
    const html = renderToStaticMarkup(<Index />);
    for (const post of POSTS) expect(html).toContain(`href="/blog/${post.slug}"`);
  });

  it('puts the blog and each post in the sitemap', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const urls = sitemap().map((entry) => new URL(entry.url).pathname);
    expect(urls).toContain('/blog');
    expect(urls).toContain('/blog/share-a-password-with-a-qr-code');
  });

  it('links the blog from the footer', async () => {
    const { SiteFooter } = await import('@/components/SiteFooter');
    expect(renderToStaticMarkup(<SiteFooter />)).toContain('href="/blog"');
  });
});
