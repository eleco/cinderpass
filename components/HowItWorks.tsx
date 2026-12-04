'use client';

import { useState } from 'react';

const steps = [
  {
    n: '01',
    title: 'Write your message',
    summary: 'It is scrambled on your device before it is sent, so we can never read it.',
    detail: (
      <>
        <p>
          When you type a secret and hit send, Cinderpass generates a random 256-bit key in your
          browser using the Web Crypto API. Your secret is encrypted with AES-256-GCM entirely
          on your device — the plaintext never leaves it.
        </p>
        <p>
          The server only ever receives the resulting ciphertext: an unreadable blob that cannot
          be reversed without the key. Even if the server were breached or subpoenaed, there is
          nothing readable to hand over.
        </p>
        <p>
          With a passphrase, the key in the link is also masked with a value derived from the
          passphrase (PBKDF2-SHA256, 600,000 iterations and a random salt), so the link alone
          cannot decrypt the message. The passphrase itself is never sent to the server.
        </p>
      </>
    ),
  },
  {
    n: '02',
    title: 'Send the link',
    summary: 'Text it, email it or message it. The key to unscramble it is only in the link.',
    detail: (
      <>
        <p>
          The share link has two parts: the secret ID (sent to the server on retrieval) and the
          decryption key (placed after the <code>#</code> character). The part after{' '}
          <code>#</code> is called the URL fragment — browsers intentionally never include it in
          HTTP requests.
        </p>
        <p>
          This means the server stores the ciphertext under the secret ID, but the key required
          to decrypt it is only in the link you send. The two halves are physically separated:
          one on the server, one only in the URL.
        </p>
        <p>
          While the page stays open after you create the link, a Delete button can burn it before
          the recipient opens it — for example, if you sent it to the wrong person.
        </p>
      </>
    ),
  },
  {
    n: '03',
    title: 'They read it once',
    summary: 'Your friend opens the link and reads the message. Then it is deleted for good.',
    detail: (
      <>
        <p>
          When the recipient opens the link, their browser extracts the key from the URL fragment
          and fetches the ciphertext from the server. Decryption happens locally in their browser
          — the key is never sent to the server.
        </p>
        <p>
          The server verifies access and deletes the encrypted payload in one atomic step.
          Only one retrieval can succeed. The response is sent after the payload is deleted,
          so a lost response cannot be retrieved again.
        </p>
        <p>
          If a passphrase was set, the recipient must enter it first. A wrong passphrase does
          not burn the secret. Five failed verification attempts lock the secret, including
          concurrent attempts, and the link alone gives no way to test guesses offline.
        </p>
      </>
    ),
  },
];

export function HowItWorks() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="flow-list">
      {steps.map((step, i) => {
        const isOpen = open === i;
        return (
          <div key={step.n} className="flow-step flow-step-expandable">
            <span>{step.n}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button
                className="flow-step-btn"
                onClick={() => setOpen(prev => prev === i ? null : i)}
                aria-expanded={isOpen}
              >
                <strong>{step.title}</strong>
                <span className="flow-step-chevron" aria-hidden="true"
                  style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}>
                  ▾
                </span>
              </button>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.875rem', opacity: 0.75 }}>
                {step.summary}
              </p>
              {isOpen && (
                <div className="flow-step-detail">
                  {step.detail}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
