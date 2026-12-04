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
      <div className="card form-card form-card-cool">
        <div className="card-header">
          <div className="card-accent">Password generator</div>
          <h3>Your new password</h3>
        </div>
        <div className="stack">
          <div className="code" aria-live="polite" data-testid="generated-password" style={{ fontSize: '1.15rem', wordBreak: 'break-all', background: 'rgba(29,35,62,0.06)', border: '1px solid var(--border)', borderRadius: '14px', padding: '0.85rem 1rem' }}>
            {password || ' '}
          </div>
          <p className={`small ${strength.tone}`} style={{ margin: 0 }}>
            {strength.label} · about {Math.round(bits)} bits of randomness
          </p>
          <div className="copy-row" style={{ flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setPassword(generatePassword(options))}>New password</button>
            <button type="button" className="secondary" onClick={copy} disabled={!password}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
            <button type="button" className="secondary" onClick={() => setSending(password)} disabled={!password}>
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
              style={{ width: '100%' }}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
            {SETS.map(({ key, label }) => (
              <label key={key} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.92rem' }}>
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
                  style={{ width: 'auto' }}
                />
                {label}
              </label>
            ))}
          </div>
          <p className="field-hint" style={{ margin: 0 }}>
            Made in your browser with its secure random generator. It is not sent anywhere unless you
            turn it into a link below.
          </p>
        </div>
      </div>

      {sending ? (
        <div className="card form-card form-card-warm" id="send">
          <div className="card-header">
            <div className="card-accent">Send it securely</div>
            <h3>Share this password as a one-time link</h3>
          </div>
          {/* key: a new password starts a fresh form. */}
          <SecretCreateForm key={sending} initial={{ text: sending, title: 'Password' }} />
        </div>
      ) : null}
    </div>
  );
}
