import { pageMetadata } from '@/lib/metadata';
import { SecretReaderFromPath } from '@/components/forms';
import { PageShell } from '@/components/PageShell';
import { SecretHero } from '@/components/SecretHero';

export const metadata = pageMetadata({
  title: 'Someone sent you a secret',
  description: 'Open it once, then it is gone. Encrypted in the sender\'s browser with Cinderpass.',
  noindex: true,
});

export default function SecretPage() {
  return (
    <PageShell>
      <SecretHero />
      <div className="surface-card">
        <SecretReaderFromPath />
      </div>
      <p className="quiet-link"><a href="/architecture">How is this secure? →</a></p>
    </PageShell>
  );
}
