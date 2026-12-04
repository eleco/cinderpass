import { pageMetadata } from '@/lib/metadata';
import { SecretReaderFromPath } from '@/components/forms';
import { SecurityExplainer } from '@/components/SecurityExplainer';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = pageMetadata({
  title: 'Someone sent you a secret',
  description: 'Open it once, then it is gone. Encrypted in the sender\'s browser with Cinderpass.',
  noindex: true,
});

export default function SecretPage() {
  return (
    <main className="dest-shell">
      <div className="dest-container">
        <div className="dest-brand">
          <a href="/" className="badge badge-solid">Cinderpass</a>
        </div>
        <div className="card" style={{ maxWidth: 680, margin: '0 auto' }}>
          <h1>Someone sent you a secret</h1>
          <p className="muted">It can only be opened once. After that, it's deleted for good.</p>
          <SecretReaderFromPath />
        </div>
        <SecurityExplainer />
        <SiteFooter />
      </div>
    </main>
  );
}
