import './globals.css';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { pageMetadata } from '@/lib/metadata';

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
    <html lang="en">
      <body className={`${jakarta.variable} ${spaceGrotesk.variable}`}>
        {children}
      </body>
    </html>
  );
}
