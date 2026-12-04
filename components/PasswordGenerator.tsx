'use client';

import { useEffect, useState } from 'react';
import { generatePassword, MIN_LENGTH, strengthBits, type PasswordOptions } from '@/lib/password';
import { SecretCreateForm } from './forms';

const DEFAULTS: PasswordOptions = { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidLookAlike: false };

const SETS: { key: 'lower' | 'upper' | 'digits' | 'symbols' | 'avoidLookAlike'; label: string }[] = [
  { key: 'lower', label: 'Lowercase (a–z)' },
  { key: 'upper', label: 'Uppercase (A–Z)' },
  { key: 'digits', label: 'Numbers (0–9)' },
  { key: 'symbols', label: 'Symbols (!@#…)' },
  { key: 'avoidLookAlike', label: 'Avoid look-alikes (l, 1, O, 0)' },
];

function strengthLabel(bits: number) {
  if (bits < 50) return { label: 'Weak', tone: 'error' };
  if (bits < 80) return { label: 'Good', tone: 'muted' };
  return { label: 'Very strong', tone: 'success' };
}

export function PasswordGenerator() {
  const [options, setOptions] = useState(DEFAULTS);
  // Generated after the page loads, so the password never appears in the static HTML.
  const [password, setPassword] = useState('');
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState('');

  useEffect(() => setPassword(generatePassword(options)), [options]);
  // An open send form always holds the password on screen, never an older one.
  useEffect(() => {
    if (sending && password && sending !== password) setSending(password);
  }, [password, sending]);

  function startSending() {
    setSending(password);
    // The form appears below the fold on phones: bring it into view.
    requestAnimationFrame(() => {
      const form = document.getElementById('send');
      form?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      form?.querySelector<HTMLButtonElement>('.send-submit')?.focus({ preventScroll: true });
    });
  }

  const ticked = (['lower', 'upper', 'digits', 'symbols'] as const).filter((key) => options[key]);

  const bits = strengthBits(options);
  const strength = strengthLabel(bits);

  function copy() {
    navigator.clipboard.writeText(password).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="stack">
      <section className="surface-card" aria-labelledby="generator-heading">
        <h2 id="generator-heading" className="box-heading">Your new password</h2>
        <div className="stack">
          <div className="code generated-password" aria-live="polite" data-testid="generated-password">
            {password || ' '}
          </div>
          <p className={`small flush ${strength.tone}`}>
            {strength.label} · about {Math.round(bits)} bits of randomness
          </p>
          <div className="button-row">
            <button type="button" onClick={() => setPassword(generatePassword(options))}>New password</button>
            <button type="button" className="secondary" onClick={copy} disabled={!password}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
            <button type="button" className="secondary" onClick={startSending} disabled={!password}>
              Send it as a one-time link ↓
            </button>
          </div>
          <div>
            <label className="label" htmlFor="password-length">Length: {options.length}</label>
            <input
              id="password-length"
              type="range"
              min={MIN_LENGTH}
              max={64}
              value={options.length}
              onChange={(e) => setOptions({ ...options, length: Number(e.target.value) })}
              className="range"
            />
          </div>
          <div className="check-grid">
            {SETS.map(({ key, label }) => (
              <label key={key} className="check">
                <input
                  type="checkbox"
                  checked={options[key]}
                  // At least one character set stays ticked.
                  disabled={ticked.length === 1 && ticked[0] === key}
                  onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
                />
                {label}
              </label>
            ))}
          </div>
          <p className="field-hint flush">
            Made in your browser with its secure random generator. It is not sent anywhere unless you
            turn it into a link below.
          </p>
        </div>
      </section>

      {sending ? (
        <section className="send-box" id="send" aria-labelledby="send-heading">
          <h2 id="send-heading" className="box-heading">Share this password as a one-time link</h2>
          {/* key: a new password starts a fresh form. */}
          <SecretCreateForm key={sending} initial={{ text: sending, title: 'Password' }} />
        </section>
      ) : null}
    </div>
  );
}
