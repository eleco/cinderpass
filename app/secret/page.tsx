import { pageMetadata } from '@/lib/metadata';
import { SecretReaderFromPath } from '@/components/forms';
import { PageShell } from '@/components/PageShell';

export const metadata = pageMetadata({
  title: 'Someone sent you a secret',
  description: 'Open it once, then it is gone. Encrypted in the sender\'s browser with Cinderpass.',
  noindex: true,
});

export default function SecretPage() {
  return (
    <PageShell>
      <section className="hero hero-tight">
        <h1>Someone sent you a secret</h1>
        <p className="lede">It opens once, then it&rsquo;s deleted. Keep this page open until you&rsquo;ve noted it.</p>
      </section>
      <div className="surface-card">
        <SecretReaderFromPath />
      </div>
      <p className="quiet-link"><a href="/architecture">How is this secure? →</a></p>
    </PageShell>
  );
}
