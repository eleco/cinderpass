import type { MetadataRoute } from 'next';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { POSTS } from '@/lib/blog';

export const dynamic = 'force-static';

const base = getConfiguredBaseUrl();

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/faq`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/architecture`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/secure-password-sharing`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/one-time-link`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/send-secret-message`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/secret-sharing-tools`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/password-generator`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/share-door-code`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/share-wifi-password`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/send-password-to-employee`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/blog`, changeFrequency: 'weekly', priority: 0.6 },
    ...POSTS.map((post) => ({ url: `${base}/blog/${post.slug}`, lastModified: post.date, changeFrequency: 'yearly' as const, priority: 0.7 })),
  ];
}
