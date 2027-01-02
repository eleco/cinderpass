'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_SECRET_BYTES } from '@/lib/api';
import { createSecretMaterial } from '@/lib/crypto';
import { createPassphraseProof } from '@/lib/passphrase';
import { retrieveAndDecryptSecret } from '@/lib/reveal';
import { OUTBOX_EVENT, rememberRequest, rememberSent } from '@/lib/outbox';
import { createRequestKeys, sealAnswer } from '@/lib/sealed';
import { readHashParam, useHashParam } from './useHashParam';
import { ShareActions } from './ShareActions';
import { qrSvgData } from '@/lib/qr';
import { secretFields } from '@/lib/secret-fields';
import { wifiJoinText } from '@/lib/wifi';
import { SECRET_OPENED_EVENT } from './SecretHero';
import { useCopy } from './useCopy';
import { usePathToken } from './usePathToken';
import { MoreOptions } from './MoreOptions';

const utf8Encoder = new TextEncoder();
const isSecretTooLarge = (text: string) => utf8Encoder.encode(text).byteLength > MAX_SECRET_BYTES;
const TOO_LARGE_MESSAGE = 'This message is over the 64 KB limit. Shorten it and try again.';

type SecretCreateResponse = { url: string; id: string; destroyToken: string };
type RequestCreateResponse = { requestUrl: string; token: string };

async function getResponseError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

function PassphraseInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={visible ? 'text' : 'password'}
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        style={{ paddingRight: '3rem' }}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="passphrase-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? '🙈' : '👁'}
      </button>
    </div>
  );
}

// `initial` pre-fills the form: a use-case page can start from a template, and the password
// generator hands over the password it made. Nothing is sent until the person submits.
// `initial.template`: the text is a template to fill in, so sending it unchanged is refused.
// One tap lays out a common message. "Label: value" lines become separate copy rows for
// the recipient, so these teach that layout without explaining it.
const STARTERS: [string, string][] = [
  ['Wi-Fi', 'Wi-Fi: \nPassword: '],
  ['Login', 'Site: \nUser: \nPassword: '],
  ['Door code', 'Door code: '],
];

export function SecretCreateForm({ initial }: { initial?: { text: string; title?: string; template?: boolean } } = {}) {
  const [secret, setSecret] = useState(initial?.text ?? '');
  const [passphrase, setPassphrase] = useState('');
  const [note, setNote] = useState(initial?.title ?? '');
  const [ttlHours, setTtlHours] = useState('24');
  const [optionsRound, setOptionsRound] = useState(0);
  const [resultUrl, setResultUrl] = useState('');
  const [secretId, setSecretId] = useState('');
  const [destroyToken, setDestroyToken] = useState('');
  const [sharedTitle, setSharedTitle] = useState('');
  const [expiresAt, setExpiresAt] = useState(0);
  const [starter, setStarter] = useState('');
  const [destroyed, setDestroyed] = useState(false);
  const [destroyStatus, setDestroyStatus] = useState('');
  const [status, setStatus] = useState('');
  const [isError, setIsError] = useState(false);
  const secretInput = useRef<HTMLTextAreaElement>(null);

  // Pick up anything typed before the page finished loading.
  useEffect(() => {
    if (secretInput.current?.value) setSecret(secretInput.current.value);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!secret.trim()) {
      setIsError(true);
      setStatus('Write your secret first.');
      secretInput.current?.focus();
      return;
    }
    if ((initial?.template && secret.trim() === initial.text.trim()) || (starter && secret.trim() === starter.trim())) {
      setIsError(true);
      setStatus('Fill in the template first: add the code or password after the text.');
      secretInput.current?.focus();
      return;
    }
    if (isSecretTooLarge(secret)) {
      setIsError(true);
      setStatus(TOO_LARGE_MESSAGE);
      secretInput.current?.focus();
      return;
    }
    setStatus('Locking your message...');
    setIsError(false);
    setResultUrl('');

    try {
      const passphraseProof = passphrase ? await createPassphraseProof(passphrase) : null;
      const encrypted = await createSecretMaterial(secret, passphraseProof?.keyMask);
      const response = await fetch('/api/secrets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          note,
          ttlHours: Number(ttlHours),
          passphraseRequired: Boolean(passphrase),
          passphraseSalt: passphraseProof?.salt,
          passphraseVerifier: passphraseProof?.verifier,
        }),
      });

      if (!response.ok) {
        throw new Error(await getResponseError(response, 'Could not create the link'));
      }
      const data = (await response.json()) as SecretCreateResponse;
      const url = `${data.url}#k=${encodeURIComponent(encrypted.keyFragment)}`;
      // For the read receipt: the id and delete token, never the message or the key.
      rememberSent({
        id: data.id, destroyToken: data.destroyToken, title: note.trim() || 'Untitled secret',
        createdAt: Date.now(), expiresAt: Date.now() + Number(ttlHours) * 3600_000,
      });
      setResultUrl(url);
      setExpiresAt(Date.now() + Number(ttlHours) * 3600_000);
      setSecretId(data.id);
      setDestroyToken(data.destroyToken);
      setSharedTitle(note.trim() || 'One-time secret');
      setDestroyed(false);
      setDestroyStatus('');
      setStatus('');
      setSecret('');
      setStarter('');
      setPassphrase('');
      setNote('');
      setTtlHours('24');
      setOptionsRound((n) => n + 1); // folds "More options" for the next secret
    } catch (error) {
      setIsError(true);
      setStatus(getErrorMessage(error, 'Something failed'));
    }
  }

  async function destroySecret() {
    if (!secretId || !destroyToken) return;
    setDestroyStatus('Deleting...');
    try {
      const response = await fetch(`/api/secrets/${secretId}/destroy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destroyToken }),
      });
      const data = (await response.json()) as { destroyed?: boolean; error?: string };
      if (!response.ok || data.error) throw new Error(data.error || 'Unable to destroy');
      setDestroyed(true);
      setDestroyStatus('');
      window.dispatchEvent(new Event(OUTBOX_EVENT)); // "Your links" shows it as deleted now
    } catch (error) {
      setDestroyStatus(getErrorMessage(error, 'Could not delete the message'));
    }
  }

  function applyStarter(text: string) {
    setStarter(text);
    setSecret(text);
    const caret = text.indexOf(': ') + 2;
    requestAnimationFrame(() => {
      secretInput.current?.focus();
      secretInput.current?.setSelectionRange(caret, caret);
    });
  }

  function sendAnother() {
    setResultUrl('');
    setDestroyed(false);
    setDestroyStatus('');
    requestAnimationFrame(() => secretInput.current?.focus());
  }

  // Once the link exists, the page is about that link: the empty form steps aside until
  // "Send another" brings it back.
  if (resultUrl) {
    return (
      <form className="send-form" onSubmit={(event) => event.preventDefault()}>
        <div className="output stack link-ready" role="status">
          {destroyed ? (
            <div className="notice-instruction notice-instruction-urgent">Message deleted. The link no longer works.</div>
          ) : (
            <>
              <h2 className="link-ready-title"><span aria-hidden="true">✓</span> Your link is ready</h2>
              <p className="link-ready-text">
                Send it by text, email or chat. It opens once, then the message is deleted.
                You'll see when it's opened under &quot;Your links&quot;.
              </p>
              <p className="link-ready-deadline">
                Deleted if not opened by {new Date(expiresAt).toLocaleString(undefined, {
                  weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                })}
              </p>
              <div className="code code-one-line" title={resultUrl}>{resultUrl}</div>
              <ShareActions
                url={resultUrl}
                shareTitle={sharedTitle}
                qrHint="Scan with a phone camera. Opening the page won't use up the link until you tap to show it."
                emphasis
              />
              {destroyStatus ? <p className="small error">{destroyStatus}</p> : null}
            </>
          )}
          <div className="link-ready-footer">
            <button type="button" className="secondary" onClick={sendAnother}>+ Send another secret</button>
            {destroyed ? null : (
              <button type="button" className="text-quiet" onClick={destroySecret}>Delete this link</button>
            )}
          </div>
        </div>
      </form>
    );
  }

  return (
    <form className="send-form" onSubmit={onSubmit}>
      <label className="sr-only" htmlFor="secret-message">Your secret</label>
      {secret ? null : (
        <div className="starters" role="group" aria-label="Start with">
          <span aria-hidden="true">Start with</span>
          {STARTERS.map(([name, text]) => (
            <button key={name} type="button" className="starter" onClick={() => applyStarter(text)}>{name}</button>
          ))}
        </div>
      )}
      <textarea
        id="secret-message"
        ref={secretInput}
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="What do you want to send?"
      />
      {/* The one setting everyone should see: how long the link waits before it is deleted. */}
      <div className="expiry-line">
        <label htmlFor="secret-ttl">Delete if not opened within</label>
        <select id="secret-ttl" className="inline-select" value={ttlHours} onChange={(e) => setTtlHours(e.target.value)}>
          <option value="1">1 hour</option>
          <option value="24">1 day</option>
          <option value="168">7 days</option>
        </select>
      </div>
      <div className="send-actions">
        <MoreOptions key={optionsRound} defaultOpen={optionsRound === 0 && Boolean(initial?.title)}>
          <div>
            <label className="label" htmlFor="secret-passphrase">Extra password (optional)</label>
            <PassphraseInput id="secret-passphrase" value={passphrase} onChange={setPassphrase} placeholder="" />
            <p className="field-hint">They'll need it to open the message. Tell them in person or by phone.</p>
          </div>
          <div>
            <label className="label" htmlFor="secret-title">Title (optional)</label>
            <input id="secret-title" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Example: Where the key is" maxLength={140} />
            <p className="field-hint">Shown before they open it, and not locked. Don't put the secret here.</p>
          </div>
        </MoreOptions>
        <button className="send-submit">Create secret link</button>
      </div>
      {status ? <p className={`small ${isError ? 'error' : 'muted'}`}>{status}</p> : null}
    </form>
  );
}

export function SecretRequestForm() {
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [ttlHours, setTtlHours] = useState('24');
  const [optionsRound, setOptionsRound] = useState(0);
  const [requestUrl, setRequestUrl] = useState('');
  const [requestToken, setRequestToken] = useState('');
  const [ownerToken, setOwnerToken] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const [cancelStatus, setCancelStatus] = useState('');
  const [sharedLabel, setSharedLabel] = useState('');
  const [status, setStatus] = useState('');
  const [isError, setIsError] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setStatus('Creating your link...');
    setIsError(false);
    setRequestUrl('');

    try {
      // The answer will be encrypted to this key pair; its private half never leaves this browser.
      const keys = await createRequestKeys();
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, note, ttlHours: Number(ttlHours), ownerToken: keys.ownerToken }),
      });
      if (!response.ok) {
        throw new Error(await getResponseError(response, 'Failed to create request link'));
      }
      const data = (await response.json()) as RequestCreateResponse;
      rememberRequest({
        token: data.token, ownerToken: keys.ownerToken, privateKey: keys.privateKey, label: label.trim(),
        createdAt: Date.now(), expiresAt: Date.now() + Number(ttlHours) * 3600_000,
      });
      setRequestUrl(`${data.requestUrl}#pk=${encodeURIComponent(keys.publicKey)}`);
      setRequestToken(data.token);
      setOwnerToken(keys.ownerToken);
      setSharedLabel(label.trim() || 'Secret request');
      setCancelled(false);
      setCancelStatus('');
      setStatus('');
      setLabel('');
      setNote('');
      setTtlHours('24');
      setOptionsRound((n) => n + 1);
    } catch (error) {
      setIsError(true);
      setStatus(getErrorMessage(error, 'Something failed'));
    }
  }

  async function cancelRequest() {
    if (!requestToken || !ownerToken) return;
    setCancelStatus('Cancelling...');
    try {
      const response = await fetch(`/api/requests/${requestToken}/destroy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ownerToken }),
      });
      const data = (await response.json()) as { destroyed?: boolean; error?: string };
      if (!response.ok || data.error) throw new Error(data.error || 'Unable to cancel');
      setCancelled(true);
      setCancelStatus('');
      window.dispatchEvent(new Event(OUTBOX_EVENT));
    } catch (error) {
      setCancelStatus(getErrorMessage(error, 'Could not cancel the request'));
    }
  }

  return (
    <form className="send-form" onSubmit={onSubmit}>
      <div>
        <label className="label" htmlFor="request-label">What are you asking for?</label>
        <input id="request-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Example: The gate code" required maxLength={100} />
      </div>
      <div className="send-actions">
        <MoreOptions key={optionsRound}>
          <div className="options-grid">
            <div>
              <label className="label" htmlFor="request-note">Note to them (optional)</label>
              <input id="request-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Example: Thanks!" maxLength={140} />
            </div>
            <div>
              <label className="label" htmlFor="request-ttl">Link works for</label>
              <select id="request-ttl" value={ttlHours} onChange={(e) => setTtlHours(e.target.value)}>
                <option value="1">1 hour</option>
                <option value="24">1 day</option>
                <option value="168">7 days</option>
              </select>
            </div>
          </div>
        </MoreOptions>
        <button className="send-submit">Create request link</button>
      </div>
      {status ? <p className={`small ${isError ? 'error' : 'muted'}`}>{status}</p> : null}
      {requestUrl ? (
        <div className="output stack">
          {cancelled ? (
            <div className="notice-instruction notice-instruction-urgent">Request cancelled. The link no longer works.</div>
          ) : (
            <>
              <div className="notice-instruction">
                Your request link is ready. Send it to them by text, email or chat. Their answer comes back
                here, under &ldquo;Your links&rdquo;, and only this browser can open it.
              </div>
              <div className="code">{requestUrl}</div>
              <ShareActions
                url={requestUrl}
                shareTitle={sharedLabel}
                qrHint="Scan with a phone camera to answer or forward this request. Made in your browser."
                onDestroy={cancelRequest}
                destroyLabel="Cancel request"
              />
              {cancelStatus ? <p className="small error">{cancelStatus}</p> : null}
            </>
          )}
        </div>
      ) : null}
    </form>
  );
}

export function SecretReaderFromPath() {
  const id = usePathToken('secret');
  const key = useHashParam('k');
  if (id === null || key === null) return <p className="muted">Loading…</p>;
  if (!id || !key) {
    return (
      <div className="stack">
        <p className="error flush"><strong>This link is incomplete</strong></p>
        <p className="muted flush">
          Part of the link is missing. Copy the whole link you were sent, including everything after the # sign.
        </p>
      </div>
    );
  }
  return <SecretReader id={id} />;
}

// One "Label: value" line of an opened message, with a button that copies only the value.
function FieldRow({ label, value }: { label: string; value: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="field-row">
      <div className="field-text">
        <div className="field-label">{label}</div>
        <div className="field-value">{value}</div>
      </div>
      <button type="button" className="secondary mini-copy" aria-label={`Copy ${label}`} onClick={() => copy(value)}>
        {copied ? '✓' : 'Copy'}
      </button>
    </div>
  );
}

// A "join network" QR code for a message holding a Wi-Fi name and password. Folded by
// default: it is for showing to another phone, such as a guest's.
function WifiJoin({ text, network }: { text: string; network: string }) {
  const [open, setOpen] = useState(false);
  const qr = useMemo(() => (open ? qrSvgData(text) : null), [open, text]);
  return (
    <div className="stack">
      <button type="button" className="secondary btn-block" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        📶 Show a QR code so another device can join this Wi-Fi
      </button>
      {qr ? (
        <div className="qr-panel">
          <svg className="qr-svg" viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`} role="img" aria-label={`QR code to join ${network}`}>
            <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#ffffff" />
            <path d={qr.path} fill="#1b2233" shapeRendering="crispEdges" />
          </svg>
          <p className="field-hint flush">Point a phone camera at it to join {network}, with nothing to type. Made on this device.</p>
        </div>
      ) : null}
    </div>
  );
}

export function SecretReader({ id }: { id: string }) {
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState('');
  const [isError, setIsError] = useState(false);
  const [secret, setSecret] = useState('');
  const [preLabel, setPreLabel] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [passphraseRequired, setPassphraseRequired] = useState(false);
  const [passphraseSalt, setPassphraseSalt] = useState<string | null>(null);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [metaRetryable, setMetaRetryable] = useState(false);
  const [metaAttempt, setMetaAttempt] = useState(0);
  const [confirmPending, setConfirmPending] = useState(false);
  const [isRevealing, setIsRevealing] = useState(false);
  const revealing = useRef(false);
  const { copied, copyError, copy } = useCopy();
  const [keyFragment, setKeyFragment] = useState(() => readHashParam('k'));

  useEffect(() => {
    const syncHash = () => {
      setKeyFragment(readHashParam('k'));
      setIsError(false);
      setStatus('');
    };
    setKeyFragment(readHashParam('k'));
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    // Clear everything tied to a previous secret (or attempt) before loading this one.
    setMetaLoaded(false);
    setMetaRetryable(false);
    setStatus('');
    setIsError(false);
    setPassphrase('');
    setSecret('');
    setLabel(null);
    setPreLabel(null);
    setPassphraseRequired(false);
    setPassphraseSalt(null);
    setConfirmPending(false);
    fetch(`/api/retrieve/${id}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (r) => ({ httpStatus: r.status, data: await r.json() }))
      .then(({ httpStatus, data }: { httpStatus: number; data: { passphraseRequired?: boolean; passphraseSalt?: string | null; note?: string | null; error?: string } }) => {
        if (controller.signal.aborted) return;
        if (data.error) {
          setIsError(true);
          setStatus(data.error);
          // Rate limits and server errors are transient; not-found and already-opened are final.
          setMetaRetryable(httpStatus === 429 || httpStatus >= 500);
        } else {
          setPassphraseRequired(Boolean(data.passphraseRequired));
          setPassphraseSalt(data.passphraseSalt ?? null);
          setPreLabel(data.note ?? null);
          setMetaLoaded(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsError(true);
          setStatus('Unable to check this secret. Check your connection and try again.');
          setMetaRetryable(true);
        }
      });
    return () => controller.abort();
  }, [id, metaAttempt]);

  async function reveal() {
    if (!metaLoaded || revealing.current || secret) return;
    revealing.current = true;
    setIsRevealing(true);
    setStatus('Fetching encrypted secret...');
    setIsError(false);
    setSecret('');
    setConfirmPending(false);
    try {
      const result = await retrieveAndDecryptSecret({
        id, keyFragment, passphraseRequired, passphraseSalt, passphrase,
      });
      setLabel(result.note);
      setSecret(result.plaintext);
      setIsError(false);
      setStatus('');
      window.dispatchEvent(new Event(SECRET_OPENED_EVENT)); // the page heading now says it's deleted
    } catch (error) {
      setIsError(true);
      setStatus(getErrorMessage(error, 'Unable to decrypt secret. The passphrase or reveal link is incorrect.'));
    } finally {
      revealing.current = false;
      setIsRevealing(false);
    }
  }

  function handleRevealClick() {
    if (!confirmPending) {
      setConfirmPending(true);
    } else {
      void reveal();
    }
  }

  const revealed = Boolean(secret);
  const fields = secret ? secretFields(secret) : [];
  const wifi = wifiJoinText(fields);

  // Not found, already opened or deleted: nothing on this page can work any more.
  const deadEnd = !metaLoaded && isError && !metaRetryable && Boolean(status) && !revealed;

  if (deadEnd) {
    return (
      <div className="stack">
        <p className="error flush"><strong>{status}</strong></p>
        <p className="muted flush">
          This link works only once, so it can&rsquo;t be opened here. Ask the sender for a new link.
        </p>
        <p className="hint-line">
          Need to send something private yourself? You can <a href="/">create your own one-time link</a>.
        </p>
      </div>
    );
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (metaLoaded && !isRevealing && !revealed) handleRevealClick();
      }}
    >
      {metaLoaded && preLabel && !revealed ? <div className="tag-accent">{preLabel}</div> : null}
      {metaLoaded && passphraseRequired && !revealed ? <div>
        <label className="label" htmlFor="reveal-passphrase">
          Enter the password they gave you
        </label>
        <PassphraseInput
          id="reveal-passphrase"
          value={passphrase}
          onChange={setPassphrase}
          placeholder=""
        />
      </div> : null}
      {revealed ? null : (
        <>
          <button disabled={!metaLoaded || isRevealing} className={`btn-block${confirmPending ? ' btn-confirm' : ''}`}>
            {confirmPending ? 'Tap again to open. You can only see it once' : 'Show the message'}
          </button>
          {confirmPending ? null : <p className="hint-line">You&rsquo;ll be asked to confirm, so chat-app previews can&rsquo;t open it by accident.</p>}
        </>
      )}
      {confirmPending && !revealed ? (
        <button type="button" className="secondary" onClick={() => setConfirmPending(false)}>Cancel</button>
      ) : null}
      {status ? <p className={`small ${isError ? 'error' : 'success'}`}>{status}</p> : null}
      {!metaLoaded && metaRetryable ? (
        <button type="button" className="secondary" onClick={() => setMetaAttempt((n) => n + 1)}>Try again</button>
      ) : null}
      {secret ? (
        <div className="output stack">
          {label ? <div className="tag-accent">{label}</div> : null}
          {fields.length ? (
            <div className="field-list">
              {fields.map((field, index) => <FieldRow key={index} label={field.label} value={field.value} />)}
            </div>
          ) : (
            <div className="code">{secret}</div>
          )}
          {wifi ? <WifiJoin text={wifi} network={fields.find((f) => /wi-?fi|network|ssid/i.test(f.label))?.value ?? ''} /> : null}
          <button type="button" className="secondary btn-block" onClick={() => copy(secret)}>
            {copied ? '✓ Copied' : 'Copy message'}
          </button>
          {copyError ? <p className="small error">{copyError}</p> : null}
        </div>
      ) : null}
      {secret ? (
        <p className="hint-line">
          Need to send something private too? You can <a href="/">create your own one-time link</a>. Free, no account.
        </p>
      ) : null}
    </form>
  );
}

export function RequestSubmitForm({
  token,
  label,
  note,
  expired,
  expiresAt,
  sealedTo,
}: {
  token: string;
  label: string;
  note: string | null;
  expired: boolean;
  expiresAt: string;
  /** The requester's public key, from the link: the answer goes straight back to them. */
  sealedTo?: string | null;
}) {
  const [sent, setSent] = useState(false);
  const [secret, setSecret] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [status, setStatus] = useState('');
  const [isError, setIsError] = useState(false);
  const [doneUrl, setDoneUrl] = useState('');
  const secretInput = useRef<HTMLTextAreaElement>(null);

  // Pick up anything typed before the page finished loading.
  useEffect(() => {
    if (secretInput.current?.value) setSecret(secretInput.current.value);
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!secret.trim()) {
      setIsError(true);
      setStatus('Write your answer first.');
      secretInput.current?.focus();
      return;
    }
    if (isSecretTooLarge(secret)) {
      setIsError(true);
      setStatus(TOO_LARGE_MESSAGE);
      secretInput.current?.focus();
      return;
    }
    setStatus('Locking and sending...');
    setIsError(false);
    setDoneUrl('');

    try {
      if (sealedTo) {
        const sealed = await sealAnswer(secret, sealedTo);
        const response = await fetch(`/api/requests/${token}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sealed: true, ...sealed }),
        });
        if (!response.ok) throw new Error(await getResponseError(response, 'Unable to send your answer'));
        setSent(true);
        setStatus('');
        setSecret('');
        return;
      }
      const passphraseProof = passphrase ? await createPassphraseProof(passphrase) : null;
      const encrypted = await createSecretMaterial(secret, passphraseProof?.keyMask);
      const response = await fetch(`/api/requests/${token}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          note: label,
          passphraseRequired: Boolean(passphrase),
          passphraseSalt: passphraseProof?.salt,
          passphraseVerifier: passphraseProof?.verifier,
        }),
      });
      const data = (await response.json()) as { revealUrl?: string; error?: string };
      if (!response.ok || data.error) throw new Error(data.error || 'Unable to submit secret');
      const fullUrl = `${data.revealUrl}#k=${encodeURIComponent(encrypted.keyFragment)}`;
      setDoneUrl(fullUrl);
      setStatus('');
      setSecret('');
      setPassphrase('');
    } catch (error) {
      setIsError(true);
      setStatus(getErrorMessage(error, 'Unable to submit'));
    }
  }

  const expiryLabel = (() => {
    const d = new Date(expiresAt);
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  })();

  if (expired) {
    return <p className="error flush">This request is no longer open.</p>;
  }

  if (sent) {
    return (
      <div className="stack">
        <p className="success flush"><strong>Sent.</strong></p>
        <p className="flush">
          Your answer went straight back to the person who asked, and only they can open it.
          There is nothing else to do.
        </p>
      </div>
    );
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div>
        <div className="tag-accent">{label}</div>
        {note ? <p className="request-note">{note}</p> : null}
      </div>
      <div>
        <label className="label" htmlFor="answer-message">Your answer</label>
        <textarea id="answer-message" ref={secretInput} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Type what they asked for" required />
      </div>
      {sealedTo ? null : (
        <div>
          <label className="label" htmlFor="answer-passphrase">Extra password (optional)</label>
          <PassphraseInput id="answer-passphrase" value={passphrase} onChange={setPassphrase} placeholder="" />
          <p className="field-hint">They'll need it to open your answer. Tell them in person or by phone.</p>
        </div>
      )}
      <button className="btn-block">Send privately</button>
      <p className="hint-line">Link works until {expiryLabel}.</p>
      {status ? <p className={`small ${isError ? 'error' : 'muted'}`}>{status}</p> : null}
      {doneUrl ? (
        <div className="output stack">
          <div className="notice-instruction notice-instruction-urgent">
            One last step: send this link back to the person who asked. It opens once, and only for whoever has the link.
          </div>
          <div className="code">{doneUrl}</div>
          <ShareActions
            url={doneUrl}
            shareTitle={label || 'One-time secret'}
            qrHint="Scan with a phone camera. Opening the page won't use up the link until they tap to show it."
          />
        </div>
      ) : null}
    </form>
  );
}
