import type { ReactNode } from 'react';
import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { SiteFooter } from '@/components/SiteFooter';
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
  { slug: 'one-time-secret-alternatives', label: 'One-Time Secret alternatives' },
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
    <main className="dest-shell">
      <JsonLd data={schema} />
      <div className="dest-container landing-container">
        <div className="dest-brand">
          <a href="/" className="badge badge-solid">Cinderpass</a>
        </div>

        {/* Hero */}
        <section className="landing-hero">
          <p className="eyebrow">{subtitle}</p>
          <h1 className="landing-h1">{title}</h1>
          <p className="landing-intro">{intro}</p>
          {form || children ? null : <a href={ctaHref} className="landing-cta">{ctaLabel} →</a>}
        </section>

        {form ? (
          <section className="card form-card form-card-warm" id="send">
            <div className="card-header">
              <div className="card-accent">Try it now</div>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{form.heading}</h2>
            </div>
            <SecretCreateForm initial={{ text: form.text, title: form.title }} />
          </section>
        ) : null}
        {children}
        {form || children ? <Outbox /> : null}

        {/* Features */}
        <section className="landing-features">
          {features.map((f) => (
            <div key={f.title} className="landing-feature">
              <strong>{f.title}</strong>
              <p>{f.body}</p>
            </div>
          ))}
        </section>

        {/* FAQ */}
        <section className="landing-faq-section">
          <h2 className="landing-h2">Common questions</h2>
          <div className="landing-faq-list">
            {faqs.map((f) => (
              <div key={f.q} className="landing-faq-item">
                <h3 className="landing-faq-q">{f.q}</h3>
                <p className="landing-faq-a">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="landing-bottom-cta">
          <p>{bottomLine}</p>
          <a href={form ? '#send' : ctaHref} className="landing-cta">{ctaLabel} →</a>
        </section>

        <nav aria-label="More from Cinderpass" style={{ display: 'flex', gap: '0.5rem 1.25rem', flexWrap: 'wrap', fontSize: '0.9rem' }}>
          {RELATED.filter((page) => page.slug !== slug).map((page) => (
            <a key={page.slug} href={`/${page.slug}`} style={{ color: 'var(--accent)' }}>{page.label} →</a>
          ))}
        </nav>

        <SiteFooter />
      </div>
    </main>
  );
}
