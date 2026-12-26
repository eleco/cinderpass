import './globals.css';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { pageMetadata } from '@/lib/metadata';
import { ASSET_RELOAD_SCRIPT } from '@/lib/asset-reload';
import { THEME_INIT_SCRIPT } from '@/lib/theme';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
});

export const metadata: Metadata = {
  ...pageMetadata({
    title: 'Send a Password or Secret That Self-Destructs — Cinderpass',
    absoluteTitle: true,
    description:
      'Send a password, door code or private message as a one-time link. Encrypted in your browser, deleted after it is read. Free, no account needed.',
  }),
  title: {
    default: 'Send a Password or Secret That Self-Destructs — Cinderpass',
    template: '%s — Cinderpass',
  },
  metadataBase: new URL(getConfiguredBaseUrl()),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme before React starts, so the server markup differs.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Before the page's own scripts, so it sees them fail during a deploy. */}
        <script dangerouslySetInnerHTML={{ __html: ASSET_RELOAD_SCRIPT }} />
      </head>
      <body className={`${jakarta.variable} ${spaceGrotesk.variable}`}>
        {children}
      </body>
    </html>
  );
}
