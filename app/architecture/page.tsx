
import { pageMetadata } from '@/lib/metadata';
import { ArchitectureMap } from '@/components/ArchitectureMap';
import { PageShell } from '@/components/PageShell';

export const metadata = pageMetadata({
  title: 'Security Architecture',
  description:
    'How Cinderpass separates ciphertext from the decryption key: browser-side encryption, URL fragment key delivery, and one-time burn semantics.',
  path: '/architecture',
});

export default function ArchitecturePage() {
  return (
    <PageShell width="reading">
      <section className="hero">
        <p className="eyebrow">Security architecture</p>
        <h1>The server stores ciphertext. The link carries the key boundary.</h1>
        <p className="lede">
          Cinderpass is built so encryption and decryption happen in browsers, while the server
          only stores opaque encrypted blobs and one-time state. The architecture is less about
          fancy crypto primitives than about keeping the decryption key physically separate from
          what the server stores.
        </p>
      </section>

      <ArchitectureMap />

      <p className="bottom-line">
        Need the full behaviour details too? <a href="/faq" className="text-link">Read the FAQ →</a>{' '}
        or <a href="/" className="text-link">create a one-time secret →</a>
      </p>
    </PageShell>
  );
}
