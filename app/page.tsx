import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { REPO_URL } from '@/lib/source';
import { Outbox } from '@/components/Outbox';
import { PageShell } from '@/components/PageShell';
import { SendBox } from '@/components/SendBox';
import { pageMetadata } from '@/lib/metadata';

const DESCRIPTION =
  'Send a password, door code or private message as a one-time link. Encrypted in your browser, deleted after it is read. Free, no account needed.';

export const metadata = pageMetadata({
  title: 'Send a Password or Secret That Self-Destructs — Cinderpass',
  absoluteTitle: true,
  description: DESCRIPTION,
  path: '/',
});

const base = getConfiguredBaseUrl();

const appSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Cinderpass',
  url: base,
  applicationCategory: 'SecurityApplication',
  operatingSystem: 'Web',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  description: DESCRIPTION,
};

const STEPS = [
  "Write it. It's locked in your browser before it leaves.",
  'Send the link by text, email or chat.',
  "They open it once. Then it's deleted for good.",
];

const QUESTIONS = [
  {
    q: 'Can you read my secret?',
    a: (
      <>
        No. It is locked on your device before it is sent, and the key stays in the link, which never
        reaches our server. The code is <a href={REPO_URL} target="_blank" rel="noopener noreferrer">open source</a>, so anyone can check.
      </>
    ),
  },
  {
    q: 'What if I sent it to the wrong person?',
    a: <>Delete it from &ldquo;Your links&rdquo; on this device, any time before it is opened (or cancel a request link before it is answered). The link then stops working.</>,
  },
  {
    q: 'How do I know it was opened?',
    a: <>&ldquo;Your links&rdquo; shows when each link was opened, or if someone tried wrong passwords. Only this browser sees it.</>,
  },
];

export default function HomePage() {
  return (
    <PageShell>
      <JsonLd data={appSchema} />
      <section className="hero">
        <h1>Tell someone a secret. Then it&rsquo;s gone.</h1>
        <p className="lede">
          A password, a door code, the Wi-Fi. Send it as a link that opens once.{' '}
          <span className="accent">Locked on your device.</span> Free, no account.
        </p>
      </section>

      <SendBox />

      <ul className="trust" aria-label="Why it is safe">
        <li><span aria-hidden="true">🔒</span> Encrypted on your device</li>
        <li><span aria-hidden="true">🔥</span> Opens once</li>
        <li><span aria-hidden="true">✓</span> See when it&rsquo;s read</li>
      </ul>

      <Outbox />

      <section id="how" className="section" aria-labelledby="how-heading">
        <h2 id="how-heading">How it works</h2>
        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step}><span className="step-num" aria-hidden="true">{index + 1}</span>{step}</li>
          ))}
        </ol>
      </section>

      <section className="section" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Questions</h2>
        <div className="qa-list">
          {QUESTIONS.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
        <p className="more-link"><a href="/faq">All questions →</a></p>
      </section>
    </PageShell>
  );
}
