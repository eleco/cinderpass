import type { ReactNode } from 'react';
import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { PageShell } from '@/components/PageShell';
import { SecretCreateForm } from '@/components/forms';
import { Outbox } from '@/components/Outbox';

// Cross-links at the foot of every landing page, so readers (and search engines) find the others.
const RELATED = [
  { slug: 'share-door-code', label: 'Share a door or lockbox code' },
  { slug: 'share-wifi-password', label: 'Share a Wi-Fi password' },
  { slug: 'send-password-to-employee', label: 'Send a password to a new employee' },
  { slug: 'password-generator', label: 'Password generator' },
  { slug: 'secure-password-sharing', label: 'Secure password sharing' },
  { slug: 'one-time-link', label: 'One-time links' },
  { slug: 'send-secret-message', label: 'Send a secret message' },
  { slug: 'secret-sharing-tools', label: 'Compare secret-sharing tools' },
];

type Faq = { q: string; a: string };
type Feature = { title: string; body: string };

export function LandingPage({
  title,
  subtitle,
  intro,
  features,
  faqs,
  ctaHref = '/',
  ctaLabel = 'Try it free — no account needed',
  slug,
  form,
  bottomLine = 'Ready to stop sharing passwords over Slack?',
  children,
}: {
  title: string;
  subtitle: string;
  intro: string;
  features: Feature[];
  faqs: Faq[];
  ctaHref?: string;
  ctaLabel?: string;
  slug: string;
  /** Shows the create form on the page, pre-filled with this template. */
  form?: { heading: string; text: string; title?: string };
  bottomLine?: string;
  /** A tool shown under the intro, in place of the form (e.g. the password generator). */
  children?: ReactNode;
}) {
  const base = getConfiguredBaseUrl();

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: `${base}/${slug}`,
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <PageShell>
      <JsonLd data={schema} />
      <section className="hero">
        <p className="eyebrow">{subtitle}</p>
        <h1>{title}</h1>
        <p className="lede">{intro}</p>
        {form || children ? null : <p className="hero-cta"><a href={ctaHref} className="text-link">{ctaLabel} →</a></p>}
      </section>

      {form ? (
        <section className="send-box" id="send" aria-labelledby="send-heading">
          <h2 id="send-heading" className="box-heading">{form.heading}</h2>
          <SecretCreateForm initial={{ text: form.text, title: form.title, template: true }} />
        </section>
      ) : null}
      {children}
      {form || children ? <Outbox /> : null}

      <section className="section">
        <ul className="feature-list">
          {features.map((f) => (
            <li key={f.title}>
              <strong>{f.title}</strong>
              <span>{f.body}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-labelledby="faq-heading">
        <h2 id="faq-heading">Common questions</h2>
        <div className="qa-list qa-static">
          {faqs.map((f) => (
            <div key={f.q} className="qa-item">
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="bottom-line">
        {bottomLine} <a href={form ? '#send' : ctaHref} className="text-link">{ctaLabel} →</a>
      </p>

      <nav className="related" aria-label="More from Cinderpass">
        {RELATED.filter((page) => page.slug !== slug).map((page) => (
          <a key={page.slug} href={`/${page.slug}`}>{page.label}</a>
        ))}
      </nav>
    </PageShell>
  );
}
