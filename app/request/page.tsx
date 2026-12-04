import { pageMetadata } from '@/lib/metadata';
import { RequestPageContent } from '@/components/RequestPageContent';
import { PageShell } from '@/components/PageShell';

export const metadata = pageMetadata({
  title: 'Someone asked you for a secret',
  description: 'Answer privately: your reply is encrypted on your device before it is sent, and can be read only once.',
  noindex: true,
});

export default function RequestPage() {
  return (
    <PageShell>
      <RequestPageContent />
      <p className="quiet-link"><a href="/architecture">How is this secure? →</a></p>
    </PageShell>
  );
}
