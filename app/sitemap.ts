import type { MetadataRoute } from 'next';
import { getConfiguredBaseUrl } from '@/lib/utils';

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
    { url: `${base}/one-time-secret-alternatives`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/password-generator`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/share-door-code`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/share-wifi-password`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/send-password-to-employee`, changeFrequency: 'monthly', priority: 0.8 },
  ];
}
