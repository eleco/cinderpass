import { pageMetadata } from '@/lib/metadata';
import { PageShell } from '@/components/PageShell';
import { JsonLd } from '@/components/JsonLd';
import { getConfiguredBaseUrl } from '@/lib/utils';
import { REPO_URL } from '@/lib/source';
import { POSTS, postDate } from '@/lib/blog';

const post = POSTS.find((p) => p.slug === 'share-a-password-with-a-qr-code')!;

export const metadata = {
  ...pageMetadata({
    title: 'Share a Password with a QR Code That Works Once',
    description: post.description,
    path: `/blog/${post.slug}`,
  }),
};

const base = getConfiguredBaseUrl();

const article = {
  '@context': 'https://schema.org',
  '@type': 'BlogPosting',
  headline: post.title,
  description: post.description,
  datePublished: post.date,
  dateModified: post.date,
  url: `${base}/blog/${post.slug}`,
  image: `${base}/og.jpg`,
  author: { '@type': 'Organization', name: 'Cinderpass', url: base },
  publisher: { '@type': 'Organization', name: 'Cinderpass', url: base },
};

export default function QrPost() {
  return (
    <PageShell width="reading">
      <JsonLd data={article} />
      <article className="prose">
        <header className="hero">
          <p className="eyebrow">Blog · {postDate(post.date)}</p>
          <h1>{post.title}</h1>
          <p className="lede">
            Your guest asks for the Wi-Fi password. You can read out sixteen random characters, or write
            them on a sticky note that will still be on the fridge next year. With Cinderpass you can show
            a QR code on your screen instead. They scan it, see the password once, and the message is
            deleted.
          </p>
        </header>

        <section>
          <h2>How it works</h2>
          <ol>
            <li>Type the password or code on <a href="/">cinderpass.com</a> and press &ldquo;Create secret link&rdquo;.</li>
            <li>Under the new link, press &ldquo;QR code&rdquo;. A black and white square appears on your screen.</li>
            <li>Your guest points their phone camera at it and opens the link.</li>
            <li>
              They tap &ldquo;Show the message&rdquo; twice. The password appears on their phone, and the
              message is deleted from our server.
            </li>
          </ol>
          <p>
            Opening the link does not use it up. Only those two taps do. A guest who opens the page and
            gets distracted can come back to it, and a phone that previews links in the background
            can&rsquo;t open the message by accident.
          </p>
        </section>

        <section>
          <h2>Why it matters where the QR code is made</h2>
          <p>
            A Cinderpass link carries the key that unlocks your message, in the part after the # sign.
            Our server never receives that part, which is why we can&rsquo;t read what you send.
          </p>
          <p>
            Paste the same link into a free QR code website and that website gets the whole link, key
            included. Whoever runs it could open your message before your guest does. So Cinderpass draws
            the QR code inside your own browser, and the link is never sent to a QR service or to anyone
            else. The code that does it is{' '}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer">open source on GitHub</a>, if you
            want to check.
          </p>
        </section>

        <section>
          <h2>When it comes in handy</h2>
          <ul>
            <li>
              <strong>Guests and the Wi-Fi.</strong> Hand over the password at the door without writing it
              down. Our <a href="/share-wifi-password">Wi-Fi page</a> starts you off with a template.
            </li>
            <li>
              <strong>A colleague at your desk.</strong> They need a login for a shared account. They scan
              it, copy it into their password manager, and it never lands in Slack or an email thread.
            </li>
            <li>
              <strong>Moving a link to your own phone.</strong> You made a link on your laptop but want to
              send it from WhatsApp. Scan it with your phone, then share it from there.
            </li>
          </ul>
          <p>
            The same button appears when you <a href="/">ask someone for a secret</a>, so a person sitting
            next to you can scan your request and type the answer on their own phone.
          </p>
        </section>

        <section>
          <h2>Two things to keep in mind</h2>
          <ul>
            <li>
              <strong>Anyone who can see your screen can scan the code</strong>, just as anyone in earshot
              hears a password read aloud. If someone else opens it first, your guest sees &ldquo;already
              opened&rdquo;. Then you know, and you can change the password.
            </li>
            <li>
              <strong>Keep it on the screen.</strong> A printed QR code on the wall works for anyone who
              photographs it, for as long as it hangs there. This one works once.
            </li>
          </ul>
        </section>

        <section>
          <h2>On a phone?</h2>
          <p>
            Next to &ldquo;QR code&rdquo; you&rsquo;ll often see &ldquo;Share link&rdquo;. It opens your
            phone&rsquo;s own share menu, so you can send the link with Messages, WhatsApp, Mail or AirDrop
            in two taps.
          </p>
        </section>

        <p className="bottom-line">
          Try it with your own Wi-Fi password. <a href="/" className="text-link">Create a one-time link →</a>
          <br />
          <span className="muted">Free, and you don&rsquo;t need an account.</span>
        </p>
      </article>
    </PageShell>
  );
}
