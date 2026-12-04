import type { Metadata } from 'next';
import { RequestPageContent } from '@/components/RequestPageContent';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata: Metadata = {
  title: 'Send a secret',
  robots: { index: false, follow: false },
};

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
