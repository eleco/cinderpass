import { pageMetadata } from '@/lib/metadata';
import { RequestPageContent } from '@/components/RequestPageContent';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = pageMetadata({
  title: 'Someone asked you for a secret',
  description: 'Answer privately: your reply is encrypted on your device before it is sent, and can be read only once.',
  noindex: true,
});

export default function RequestPage() {
  return (
    <main className="dest-shell">
      <div className="dest-container">
        <div className="card" style={{ maxWidth: 680, margin: '0 auto' }}>
          <RequestPageContent />
        </div>
        <SiteFooter />
      </div>
    </main>
  );
}
