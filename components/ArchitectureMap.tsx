const surfaces = [
  {
    title: 'Sender browser',
    eyebrow: 'Client-side encryption',
    points: [
      'Generates a fresh random 256-bit AES key with Web Crypto.',
      'Encrypts plaintext with AES-256-GCM before upload.',
      'Renders share QR codes locally as inline SVGs and can mask `#k` with a passphrase.',
    ],
  },
  {
    title: 'Cinderpass server',
    eyebrow: 'Ciphertext storage',
    points: [
      'Receives ciphertext, IV, note, expiry, and hashed auth tokens.',
      'Never receives plaintext, `#k`, `#pk`, or raw passphrases.',
      'Serializes verification, 5-attempt lockout, and deletion in atomic Redis Lua scripts.',
    ],
  },
  {
    title: 'Recipient browser',
    eyebrow: 'Client-side decryption',
    points: [
      'Reads the `#k` or `#pk` fragment locally from the shared link.',
      'Validates fragment format before triggering the irreversible burn.',
      'Decrypts in-browser after server-side proof verification if required.',
    ],
  },
] as const;

const transfers = [
  {
    title: 'Upload from sender to server',
    from: 'Sender browser',
    to: 'Cinderpass server',
    payload: 'ciphertext + IV + metadata',
    note: 'The upload contains no plaintext or raw AES key. The key is shared separately in the reveal link.',
    tone: 'warm',
  },
  {
    title: 'Shared link between people',
    from: 'Sender',
    to: 'Recipient',
    payload: '/secret/abc123#k=random-key',
    note: 'The secret ID points to the stored ciphertext. The `#k` fragment (and any QR code built from it) stays in the browser.',
    tone: 'deep',
  },
  {
    title: 'Reveal request from recipient to server',
    from: 'Recipient browser',
    to: 'Cinderpass server',
    payload: '/api/retrieve/:id',
    note: 'Browsers do not send URL fragments in HTTP requests, so the server never sees `#k`.',
    tone: 'cool',
  },
] as const;

const protocols = [
  {
    title: 'Passphrase v2 (no offline oracle)',
    eyebrow: 'PBKDF2-SHA256 + HKDF split',
    points: [
      'Runs 600,000-iteration PBKDF2-SHA256 with a random 16-byte `v2.` salt.',
      'HKDF derives two independent secrets: `cinderpass:key-mask:v2` and `cinderpass:verifier:v2`.',
      'The link holds `v2.<base64(key XOR mask)>` with no authentication tag, so a leaked link alone gives no way to test guesses offline.',
      'The server compares only `SHA-256(verifier)` and locks the secret after 5 wrong guesses without burning it.',
    ],
  },
  {
    title: 'Sealed requests (public-key return)',
    eyebrow: 'P-256 ECDH + HKDF + AES-256-GCM',
    points: [
      'The requester browser generates a P-256 key pair: the private key stays in `localStorage`, and the public key rides in `#pk`.',
      'The responder seals their answer to `#pk` using an ephemeral P-256 key (`epk` as HKDF salt) and AES-256-GCM.',
      'Only the holder of `ownerToken` can fetch the sealed ciphertext (deleting it atomically) or cancel an open request.',
    ],
  },
] as const;

// The copy marks code with backticks; show those parts as <code>.
function Text({ children }: { children: string }) {
  return <>{children.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;
}

export function ArchitectureMap() {
  return (
    <div className="architecture-page-stack">
      <section className="architecture-surfaces" aria-labelledby="architecture-surfaces-title">
        <div className="architecture-section-head">
          <div className="eyebrow">System surfaces</div>
          <h2 id="architecture-surfaces-title">Three places, three different trust boundaries.</h2>
        </div>

        <div className="architecture-surface-grid">
          {surfaces.map((surface) => (
            <article key={surface.title} className="architecture-surface-card">
              <div className="architecture-surface-eyebrow">{surface.eyebrow}</div>
              <h3>{surface.title}</h3>
              <ul className="architecture-list">
                {surface.points.map((point) => (
                  <li key={point}><Text>{point}</Text></li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="architecture-transfers" aria-labelledby="architecture-transfers-title">
        <div className="architecture-section-head">
          <div className="eyebrow">Data movement</div>
          <h2 id="architecture-transfers-title">What moves, and what stays separated.</h2>
        </div>

        <div className="architecture-transfer-list">
          {transfers.map((transfer) => (
            <article key={transfer.title} className={`architecture-transfer-card architecture-transfer-${transfer.tone}`}>
              <div className="architecture-transfer-topline">{transfer.title}</div>
              <div className="architecture-transfer-route">
                <span>{transfer.from}</span>
                <span className="architecture-transfer-arrow" aria-hidden="true">→</span>
                <span>{transfer.to}</span>
              </div>
              <div className="architecture-transfer-payload">{transfer.payload}</div>
              <p><Text>{transfer.note}</Text></p>
            </article>
          ))}
        </div>
      </section>

      <section className="architecture-protocols" aria-labelledby="architecture-protocols-title">
        <div className="architecture-section-head">
          <div className="eyebrow">Cryptographic flows</div>
          <h2 id="architecture-protocols-title">Passphrase protection and sealed secret requests.</h2>
        </div>

        <div className="architecture-split-grid">
          {protocols.map((protocol) => (
            <article key={protocol.title} className="architecture-split-card">
              <div className="architecture-surface-eyebrow">{protocol.eyebrow}</div>
              <h3>{protocol.title}</h3>
              <ul className="architecture-list">
                {protocol.points.map((point) => (
                  <li key={point}><Text>{point}</Text></li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="architecture-split" aria-labelledby="architecture-split-title">
        <div className="architecture-section-head">
          <div className="eyebrow">Key separation</div>
          <h2 id="architecture-split-title">The design works because the two halves stay apart.</h2>
        </div>

        <div className="architecture-split-grid">
          <article className="architecture-split-card architecture-split-card-strong">
            <h3>Server-visible</h3>
            <ul className="architecture-list">
              <li>Secret ID and request token</li>
              <li>Ciphertext, IV, and responder ephemeral public key (<code>epk</code>)</li>
              <li>Expiry, title/note, and closed/receipt state</li>
              <li><code>v2.</code> passphrase salt and <code>SHA-256</code> hashes of verifier, destroy, and owner tokens</li>
            </ul>
          </article>

          <article className="architecture-split-card architecture-split-card-accent">
            <h3>Browser-local only</h3>
            <ul className="architecture-list">
              <li>Plaintext before encryption and after decryption</li>
              <li>Random 256-bit AES key and passphrase <code>keyMask</code></li>
              <li><code>#k</code> and <code>#pk</code> URL fragments (plus local SVG QR codes)</li>
              <li>Requester P-256 private key in <code>localStorage</code></li>
            </ul>
          </article>
        </div>
      </section>
    </div>
  );
}
