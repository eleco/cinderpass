import { pageMetadata } from '@/lib/metadata';
import { FaqAccordion } from '@/components/FaqAccordion';
import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { PageShell } from '@/components/PageShell';

export const metadata = pageMetadata({
  title: 'FAQ',
  description:
    'How Cinderpass works, how strong the security is, and what happens to your secrets after they are read.',
  path: '/faq',
});

const sections = [
  {
    heading: 'Using the app',
    items: [
      {
        q: 'What happens when someone opens my link?',
        a: 'The server deletes the encrypted contents from storage in the same atomic step that verifies the retrieval, then sends them to the browser for local decryption. Further retrievals fail. If the response is lost, the secret cannot be retrieved again.',
      },
      {
        q: 'Can I open the link myself to check it worked?',
        a: 'No. The first successful retrieval burns the secret. If you open your own link, the recipient will get an "already opened" error. Give it a title (shown before it is opened) so you don\'t need to check it yourself.',
      },
      {
        q: 'What is the difference between sending a secret and asking for one?',
        a: 'Send a secret is for when you already have the secret and want to send it. You encrypt it, generate a link, and send that link to the recipient. Ask for a secret is for when you need someone to send you a secret — you generate a request page, share that URL, and the other person submits the secret through it. Their answer is encrypted in their browser to a key only your browser holds, and comes straight back to your page, under "Your links". Nothing has to be sent back.',
      },
      {
        q: 'What does the passphrase do and when should I use it?',
        a: 'A passphrase adds a second encryption layer on top of the URL key. Even if the link is intercepted, the attacker cannot decrypt the secret without also knowing the passphrase. Use it when the communication channel you\'re using to send the link is not fully trusted — for example, email. Send the passphrase through a different channel, like a phone call or a separate messaging app.',
      },
      {
        q: 'What if the link expires before the recipient opens it?',
        a: 'The link becomes invalid and the secret is permanently inaccessible. You\'ll need to create a new one. Choose a longer expiry (up to 7 days) if the recipient may not open it immediately.',
      },
      {
        q: 'Can I cancel a secret or request after sending the link?',
        a: 'Yes. You can delete an unopened secret or cancel an open request right next to the share link, or later from "Your links" on the same device. Doing so clears it from the live database and invalidates the link immediately. Provider backups have separate retention policies.',
      },
      {
        q: 'How can I share a link without copying and pasting?',
        a: 'Every link offers a built-in QR code (rendered inside your browser, never sent to an external QR website) so someone nearby—or your own phone—can scan it straight from your screen. On phones, tablets and Safari, a Share link button also opens your device\'s native share sheet for Messages, WhatsApp, AirDrop, Signal or Mail in one tap.',
      },
      {
        q: 'Is there a size limit for secrets?',
        a: 'Secrets are capped at about 64 KB of text. This is more than enough for any credential, API key, certificate, or recovery code. Cinderpass is not designed for transferring files.',
      },
    ],
  },
  {
    heading: 'Security',
    items: [
      {
        q: 'Does Cinderpass ever see my secret?',
        a: 'No. Encryption happens entirely in your browser before anything is sent to the server. The server only stores ciphertext — the encrypted output. Without the decryption key, which never leaves your browser, the ciphertext is unreadable.',
      },
      {
        q: 'Where is the decryption key stored?',
        a: 'The key fragment is placed in the URL after the # character (the "hash" or "fragment"). Browsers intentionally do not include the fragment in HTTP requests, so it is never transmitted to the Cinderpass server. It exists only in the share link itself.',
      },
      {
        q: 'How is the decryption key generated?',
        a: 'Cinderpass generates a fresh random 256-bit key in your browser using the Web Crypto API\'s cryptographically secure random number generator (`crypto.getRandomValues`). That random key is used for AES-256-GCM encryption before anything is sent to the server. If you add a passphrase, it does not replace the random key — it only protects the key fragment in the link with an additional client-side transformation.',
      },
      {
        q: 'What happens if someone intercepts the link in transit?',
        a: 'If the link is intercepted and opened before the intended recipient, the secret is burned on first open and the recipient will see an "already opened" error — alerting them that something went wrong. A passphrase provides an additional layer: even with the link, the attacker cannot decrypt without the passphrase.',
      },
      {
        q: 'How strong is the encryption?',
        a: 'Secrets are encrypted with AES-256-GCM using a 256-bit key generated by the browser\'s cryptographically secure random number generator. AES-256-GCM is an authenticated cipher — it detects any tampering with the ciphertext. This is the same algorithm used by TLS 1.3 and is considered secure against all known attacks including quantum computing threats in the near term.',
      },
      {
        q: 'What does the passphrase protect against specifically?',
        a: 'Someone who intercepts a protected link cannot open it without the passphrase, and cannot test guesses offline. The browser runs PBKDF2-SHA256 (600,000 iterations, random salt stored on the server) and derives two independent values: a verifier that the server checks, and a mask that hides the encryption key in the link. Every guess produces a plausible-looking key, so the only way to tell a right guess from a wrong one is the server check, and five failed checks lock the secret, including concurrent attempts. A wrong passphrase never burns the secret. Older links retain their original protection until expiry; recreate them to upgrade. Someone who has both the link and a copy of the database could still guess offline, so a strong passphrase is still worthwhile.',
      },
      {
        q: 'Can Cinderpass employees read my secrets?',
        a: 'Not passively — the decryption key is in the URL fragment, which browsers never include in HTTP requests, so it is never transmitted to the server. The server stores only ciphertext. However, because the server also serves the JavaScript that runs in your browser, the security model depends on that code being what is publicly published on GitHub. A malicious or compromised server could serve modified JavaScript that exfiltrates the key. This is why the source code is open and every deployed build is linked to a specific commit — so you can verify what is actually running.',
      },
      {
        q: 'What if two people open the link at the same time?',
        a: 'Only one retrieval can succeed. A single atomic Redis script handles verification, failed attempts, and burn, so concurrent requests are serialized. The winning request deletes the stored payload before returning it; later requests see a closed secret.',
      },
      {
        q: 'Has Cinderpass been independently audited?',
        a: 'Not yet. An independent security review is on the roadmap. In the meantime, the full source code is publicly available and the deployed build is linked to a specific commit so anyone can verify the code running in production matches what is in the repository.',
      },
    ],
  },
  {
    heading: 'Trust & verification',
    items: [
      {
        q: 'How do I know the deployed app matches the open-source code?',
        a: 'The footer of every page shows a short commit hash that links directly to the corresponding commit on GitHub. The GET /api/version endpoint returns the full commit SHA and build timestamp in JSON. You can compare these against the public repository to verify the deployed code.',
      },
      {
        q: 'Can I self-host Cinderpass?',
        a: 'Yes. Cinderpass is a static Next.js site plus a small Cloudflare Worker for the API, backed by Redis (Upstash). Clone the repository, add your Upstash credentials as Worker secrets, and run npm run deploy. There are no migrations or scheduled jobs.',
      },
      {
        q: 'Is the source code open?',
        a: 'Yes. The full source is available at github.com/eleco/cinderpass. You are free to inspect, fork, self-host, or contribute.',
      },
    ],
  },
  {
    heading: 'Data & privacy',
    items: [
      {
        q: 'What data does Cinderpass store?',
        a: 'For each secret: the ciphertext, IV, the title (if provided), the expiry timestamp, a hash of the destroy token, a failed-passphrase-attempt counter, and — when a passphrase is used — the salt and a hash of the derived verifier. For read receipts, a separate record keeps the destroy-token hash, the expiry and the time the link was opened or deleted, for 7 days after it expires. The server never stores plaintext, the decryption key, or the passphrase itself.',
      },
      {
        q: 'How long is data retained?',
        a: 'Retrieval and destruction delete the stored secret — ciphertext, IV, label, note, passphrase data, and destroy token — and its linked request. Only a marker saying why the link closed remains, for 24 hours, plus the read receipt (no content) for 7 days after expiry. An answer to a request waits up to 7 days for the requester to open it. Expiry blocks retrieval immediately, and expired secrets are deleted automatically at their expiry time. Provider backups have separate retention policies. Recipient copies cannot be erased by Cinderpass.',
      },
      {
        q: 'Is any personal information collected?',
        a: 'No accounts or email addresses are required, and Cinderpass uses no analytics, trackers, or cookies: the site\'s security policy only lets your browser talk to Cinderpass itself. Like any website, the hosting provider (Cloudflare) handles request metadata such as IP addresses to serve and protect the site, and keeps short-lived request logs.',
      },
    ],
  },
];

const base = getConfiguredBaseUrl();

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  url: `${base}/faq`,
  mainEntity: sections.flatMap((s) =>
    s.items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    }))
  ),
};

export default function FaqPage() {
  return (
    <PageShell width="reading">
      <JsonLd data={faqSchema} />
      <section className="hero">
        <h1>Frequently asked questions</h1>
        <p className="lede">How Cinderpass works, how strong the security is, and what happens to your secrets.</p>
      </section>
      <FaqAccordion sections={sections} />
    </PageShell>
  );
}
