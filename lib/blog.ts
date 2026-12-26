// Blog posts, newest first. The index page and the sitemap read this list.
export type Post = { slug: string; title: string; description: string; date: string };

export const POSTS: Post[] = [
  {
    slug: 'share-a-password-with-a-qr-code',
    title: 'Share a password with a QR code that only works once',
    description:
      'Show a one-time link as a QR code on your screen. Your guest scans it, sees the password once, and the message is deleted. The code is made in your browser.',
    date: '2026-12-26',
  },
];

export const postDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
