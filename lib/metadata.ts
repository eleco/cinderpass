import type { Metadata } from 'next';

// Shared page metadata: canonical address, and the preview card that chat apps and social
// networks show when a Cinderpass link is pasted. Next replaces (does not merge) a parent's
// openGraph and twitter objects, so every page builds the full set here.
export const SITE_NAME = 'Cinderpass';
export const OG_IMAGE = { url: '/og.jpg', width: 1200, height: 630, alt: 'Cinderpass: send a secret that disappears after it is read' };

export function pageMetadata(page: {
  title: string;
  description: string;
  /** Canonical path, e.g. '/faq'. Omit for pages that must not be indexed. */
  path?: string;
  /** Use the title as is, without the "— Cinderpass" suffix. */
  absoluteTitle?: boolean;
  noindex?: boolean;
}): Metadata {
  const fullTitle = page.absoluteTitle ? page.title : `${page.title} — ${SITE_NAME}`;
  return {
    title: page.absoluteTitle ? { absolute: page.title } : page.title,
    description: page.description,
    ...(page.path ? { alternates: { canonical: page.path } } : {}),
    ...(page.noindex ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title: fullTitle,
      description: page.description,
      ...(page.path ? { url: page.path } : {}),
      images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description: page.description, images: [OG_IMAGE.url] },
  };
}
