import { pageMetadata } from '@/lib/metadata';
import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = pageMetadata({
  title: 'One-Time Secret Alternatives in 2026',
  description:
    'Comparing 11 One-Time Secret alternatives: 1time.io, Password Pusher, Yopass, PrivateBin, Bitwarden Send, 1Password, SnapPass, Hemmelig, scrt.link, Doppler Share and Cinderpass. Encryption, features and honest trade-offs.',
  path: '/one-time-secret-alternatives',
});

const base = getConfiguredBaseUrl();

// true = ✓, false = –, null = the tool's documentation does not say, string = shown as written.
type Cell = boolean | null | string;
type Row = {
  name: string; enc: 'Browser' | 'Server'; safePass: Cell; lockout: Cell; receipts: Cell; request: Cell; destroy: Cell; oss: Cell;
  highlight?: boolean;
};

// Server-side encryption means the server can decrypt; browser-side means it cannot.
const COMPARISON: Row[] = [
  { name: 'One-Time Secret', enc: 'Server', safePass: false, lockout: null, receipts: null, request: false, destroy: false, oss: true },
  { name: 'Yopass', enc: 'Browser', safePass: false, lockout: null, receipts: 'Paid licence', request: false, destroy: false, oss: true },
  { name: 'PrivateBin', enc: 'Browser', safePass: true, lockout: 'Not possible¹', receipts: null, request: false, destroy: true, oss: true },
  { name: 'Bitwarden Send', enc: 'Browser', safePass: true, lockout: null, receipts: 'Status only', request: false, destroy: true, oss: true },
  { name: '1Password sharing', enc: 'Browser', safePass: 'Email check instead', lockout: null, receipts: null, request: false, destroy: true, oss: false },
  { name: '1time.io', enc: 'Browser', safePass: true, lockout: null, receipts: 'Read or not, no time', request: true, destroy: true, oss: true },
  { name: 'Password Pusher', enc: 'Server', safePass: null, lockout: 'Tries logged', receipts: '✓ audit log', request: true, destroy: true, oss: true },
  { name: 'SnapPass', enc: 'Server', safePass: false, lockout: false, receipts: 'Read or not (API)', request: false, destroy: false, oss: true },
  { name: 'Hemmelig', enc: 'Browser', safePass: null, lockout: null, receipts: 'Webhook (admin)', request: true, destroy: true, oss: 'Source available' },
  { name: 'scrt.link', enc: 'Browser', safePass: null, lockout: null, receipts: null, request: null, destroy: null, oss: true },
  { name: 'Doppler Share', enc: 'Browser', safePass: null, lockout: null, receipts: null, request: false, destroy: null, oss: false },
  { name: 'Cinderpass', enc: 'Browser', safePass: true, lockout: '✓ after 5', receipts: '✓ time + wrong tries', request: true, destroy: true, oss: true, highlight: true },
];

const cell = (value: Cell) => (typeof value === 'string' ? value : value === null ? 'Not documented' : value ? '✓' : '–');

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  url: `${base}/one-time-secret-alternatives`,
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Is One-Time Secret secure?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'One-Time Secret encrypts secrets at rest on its servers, so it is more secure than sending plaintext over email or Slack. However, the server receives your secret in plaintext over TLS and performs the encryption itself — meaning the server holds the decryption capability. This is server-side encryption, not end-to-end encryption.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can One-Time Secret read my secrets?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes, in principle. One-Time Secret uses server-side encryption. The plaintext secret travels to their server over TLS, where it is encrypted for storage. Because the server performs the encryption, it also holds the ability to decrypt. Their own documentation states: "Your secrets are securely encrypted on our servers." This differs from tools like Yopass, PrivateBin, Bitwarden Send, and Cinderpass, which encrypt in the browser before any data reaches the server.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the difference between One-Time Secret and Yopass?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yopass encrypts secrets in the browser using PGP/AES-256 before they reach the server, so the server never holds the decryption key. One-Time Secret encrypts on the server, meaning the server can decrypt. Both burn the secret on first read, but Yopass has a stronger confidentiality guarantee against a compromised or malicious server.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the best free One-Time Secret alternative?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'For browser-side encryption with no account required, Cinderpass, 1time.io and Yopass are the strongest free alternatives. 1time.io adds file sharing, a CLI and a browser extension. Cinderpass is built for non-technical recipients, shows the sender when a secret was opened, locks a secret after five wrong passphrases, and seals request answers to a key only the requester holds. Both have a request flow whose answer comes back to you. All options listed here are free for basic use.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I self-host a One-Time Secret alternative?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Yopass, PrivateBin, 1time.io, Password Pusher, SnapPass and Cinderpass are all open source and self-hostable. PrivateBin is the most widely self-hosted option; 1time.io and Password Pusher ship Docker images. Hemmelig can also be self-hosted, but its repository was archived in October 2026 and its licence is source-available rather than open source. Cinderpass is a static site plus a small Cloudflare Worker and an Upstash Redis database, and deploys to a free Cloudflare account.',
      },
    },
  ],
};

export default function OTSAlternativesPage() {
  return (
    <main className="dest-shell">
      <JsonLd data={faqSchema} />
      <div className="dest-container" style={{ width: 'min(980px, calc(100vw - 2rem))' }}>

        <div className="dest-brand">
          <a href="/" className="badge badge-solid">Cinderpass</a>
        </div>

        <article style={{ display: 'grid', gap: '2rem' }}>

          {/* Header */}
          <header style={{ display: 'grid', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)' }}>
              Guide · Updated 2026
            </div>
            <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.04em', fontSize: 'clamp(1.8rem, 5vw, 2.8rem)', lineHeight: 1.05 }}>
              One-Time Secret alternatives in 2026
            </h1>
            <p style={{ margin: 0, fontSize: '1.1rem', color: 'var(--muted)', lineHeight: 1.6 }}>
              One-Time Secret popularised the burn-after-read category in 2012. Since then, the encryption
              model has moved on. Here is an honest comparison of the best alternatives — what each one
              actually does with your secret, verified from source code and documentation.
            </p>
          </header>

          {/* Why people look */}
          <section style={{ display: 'grid', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.03em', fontSize: '1.5rem' }}>
              Why people look for alternatives
            </h2>
            <p style={{ margin: 0, lineHeight: 1.7 }}>
              One-Time Secret remains the most recognised tool in this category and still works well for
              casual use. But the original architecture has a meaningful limitation: encryption happens on
              the server, not in your browser. Your secret travels to their infrastructure in plaintext
              over TLS, and the server performs the encryption. That means the server can also perform
              the decryption — which is a different trust model from tools where the key never leaves
              your device.
            </p>
            <p style={{ margin: 0, lineHeight: 1.7 }}>
              Teams with stricter security requirements, or those sharing anything beyond low-sensitivity
              content, typically want browser-side encryption: the server stores only ciphertext and has
              no mechanism to decrypt it, regardless of who asks.
            </p>
          </section>

          {/* Criteria */}
          <section style={{ display: 'grid', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.03em', fontSize: '1.5rem' }}>
              What to look for
            </h2>
            <p style={{ margin: 0, lineHeight: 1.7 }}>
              Not all burn-after-read tools are equivalent. These are the questions that separate a strong
              security model from a weaker one:
            </p>
            <ul style={{ margin: 0, paddingLeft: '1.4rem', display: 'grid', gap: '0.5rem', lineHeight: 1.7 }}>
              <li><strong>Where does encryption happen?</strong> Browser-side means the server only ever sees ciphertext. Server-side means the server received your plaintext.</li>
              <li><strong>Does the server hold the decryption key?</strong> If yes, a compromised or subpoenaed server can expose your secrets.</li>
              <li><strong>Does a wrong passphrase burn the secret?</strong> If so, a typo destroys the secret before the recipient ever sees it — a significant usability and security problem.</li>
              <li><strong>Can you request a secret, not just send one?</strong> Some workflows require collecting credentials from another person, not just sharing your own.</li>
              <li><strong>Can you destroy a link before it is opened?</strong> Essential if you sent a link to the wrong address.</li>
              <li><strong>Is the source code auditable?</strong> For a tool handling sensitive credentials, open source is a baseline trust requirement.</li>
            </ul>
          </section>

          {/* Comparison table */}
          <section style={{ display: 'grid', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.03em', fontSize: '1.5rem' }}>
              Comparison at a glance
            </h2>
            <div style={{ overflowX: 'auto', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem', minWidth: 900 }}>
                <thead>
                  <tr style={{ background: 'rgba(29,35,62,0.04)', textAlign: 'left' }}>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Tool</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Encryption</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Safe passphrase</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Locks after wrong guesses</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Read receipts</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Request flow</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Destroy before open</th>
                    <th style={{ padding: '0.7rem 0.65rem', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>Open source</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row, i) => (
                    <tr
                      key={row.name}
                      style={{
                        background: row.highlight ? 'rgba(255,107,61,0.06)' : i % 2 === 0 ? 'transparent' : 'rgba(29,35,62,0.02)',
                        fontWeight: row.highlight ? 600 : 400,
                      }}
                    >
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{row.name}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)', color: row.enc === 'Server' ? 'var(--danger)' : 'var(--success)' }}>{row.enc === 'Server' ? 'Server (can decrypt)' : 'Browser'}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.safePass)}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.lockout)}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.receipts)}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.request)}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.destroy)}</td>
                      <td style={{ padding: '0.65rem 0.65rem', borderBottom: '1px solid var(--border)' }}>{cell(row.oss)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--muted)', lineHeight: 1.5 }}>
              "Safe passphrase" means a wrong passphrase does not burn the secret. "Locks after wrong guesses" means the secret locks after a set number of wrong passphrases, so a leaked link cannot be guessed open; ¹ PrivateBin checks the password in the browser, so its server cannot count wrong tries. "Not documented" means the tool's own documentation does not say. Verified from source code and official documentation in April 2026; all tools re-checked for lockout and read receipts in December 2026.
            </p>
          </section>

          {/* Which one */}
          <section style={{ display: 'grid', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.03em', fontSize: '1.5rem' }}>
              Which one should you use?
            </h2>
            <ul style={{ margin: 0, paddingLeft: '1.4rem', display: 'grid', gap: '0.6rem', lineHeight: 1.7 }}>
              <li><strong>You need to collect a secret from someone, not just send one →</strong> Cinderpass or 1time.io (browser-side, the answer comes back to you), or Password Pusher (server-side)</li>
              <li><strong>You want to know when your secret was read, without an account →</strong> Cinderpass</li>
              <li><strong>You want a full audit trail of who viewed it and from where →</strong> Password Pusher</li>
              <li><strong>You need to send files, or want a CLI or browser extension →</strong> 1time.io</li>
              <li><strong>You need team accounts, audit logs or your own branding →</strong> Password Pusher (paid plans)</li>
              <li><strong>You are already on Bitwarden or 1Password →</strong> Bitwarden Send or 1Password item sharing (no extra tool needed)</li>
              <li><strong>You need a link several people can open, for weeks →</strong> Doppler Share or 1time.io</li>
              <li><strong>You want to self-host on PHP with no database →</strong> PrivateBin</li>
              <li><strong>You want browser-side encryption, self-hosted, Go stack →</strong> Yopass</li>
              <li><strong>Server-side encryption is acceptable and you want the most battle-tested option →</strong> One-Time Secret</li>
              <li><strong>You are sending to someone non-technical, or want open-source code you can verify against the deployed build →</strong> Cinderpass</li>
            </ul>
          </section>

          {/* FAQ */}
          <section style={{ display: 'grid', gap: '1rem' }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', letterSpacing: '-0.03em', fontSize: '1.5rem' }}>
              Frequently asked questions
            </h2>
            <div style={{ display: 'grid', gap: '1.25rem' }}>
              {faqSchema.mainEntity.map((item) => (
                <div key={item.name} style={{ display: 'grid', gap: '0.4rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>{item.name}</h3>
                  <p style={{ margin: 0, lineHeight: 1.7, color: 'var(--muted)' }}>{item.acceptedAnswer.text}</p>
                </div>
              ))}
            </div>
          </section>

          {/* CTA */}
          <div style={{ display: 'grid', gap: '0.75rem', padding: '1.5rem', borderRadius: '20px', background: 'var(--surface)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <strong style={{ fontSize: '1.1rem' }}>Try Cinderpass — no account needed</strong>
            <p style={{ margin: 0, color: 'var(--muted)', lineHeight: 1.6 }}>
              Browser-side AES-256-GCM encryption, burn-after-read links, passphrase protection, and a request flow for collecting credentials from others.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <a href="/" className="btn btn-primary" style={{ width: 'auto' }}>Share a secret →</a>
              <a href="/secure-password-sharing" style={{ color: 'var(--muted)', fontSize: '0.9rem', display: 'flex', alignItems: 'center' }}>How it works →</a>
            </div>
          </div>

          {/* Internal links */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '1.5rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.9rem', color: 'var(--muted)' }}>
            <a href="/secure-password-sharing" style={{ color: 'var(--accent)' }}>Secure password sharing →</a>
            <a href="/one-time-link" style={{ color: 'var(--accent)' }}>One-time links →</a>
            <a href="/send-secret-message" style={{ color: 'var(--accent)' }}>Send a secret message →</a>
            <a href="/faq" style={{ color: 'var(--accent)' }}>FAQ →</a>
          </div>

        </article>
        <SiteFooter />
      </div>
    </main>
  );
}
