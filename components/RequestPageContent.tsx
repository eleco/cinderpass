'use client';

import { useEffect, useState } from 'react';
import { RequestSubmitForm } from './forms';
import { useHashParam } from './useHashParam';
import { usePathToken } from './usePathToken';

type RequestInfo = { state: 'open' | 'used'; label: string; note: string | null; expiresAt: string; sealed?: boolean };

type View =
  | { kind: 'loading' }
  | { kind: 'notice'; title: string; body: string; retry?: boolean }
  | { kind: 'open'; info: RequestInfo };

const NOT_FOUND = { kind: 'notice', title: 'Request not found', body: "This link doesn't work. It may have been mistyped or removed." } as const;

export function RequestPageContent() {
  const token = usePathToken('request');
  const pk = useHashParam('pk');
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (token === null) return;
    if (!token) { setView(NOT_FOUND); return; }
    const controller = new AbortController();
    setView({ kind: 'loading' });
    fetch(`/api/requests/${token}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 404) return setView(NOT_FOUND);
        if (response.status === 410) {
          return setView({ kind: 'notice', title: 'Link closed', body: 'This link has expired, or the answer has already been sent.' });
        }
        if (!response.ok) throw new Error(String(response.status));
        const info = (await response.json()) as RequestInfo;
        if (info.state === 'used') {
          return setView({ kind: 'notice', title: 'Link closed', body: 'This link has expired, or the answer has already been sent.' });
        }
        setView({ kind: 'open', info });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setView({ kind: 'notice', title: 'Could not load this request', body: 'Check your connection and try again.', retry: true });
      });
    return () => controller.abort();
  }, [token, attempt]);

  if (view.kind === 'loading' || (view.kind === 'open' && view.info.sealed && pk === null)) {
    return <section className="hero hero-tight"><p className="lede">Loading…</p></section>;
  }
  if (view.kind === 'notice') {
    return (
      <section className="hero hero-tight">
        <h1>{view.title}</h1>
        <p className="lede">{view.body}</p>
        {view.retry ? <button type="button" className="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
      </section>
    );
  }
  // Sealed requests carry the requester's public key in the fragment, which the server never sees.
  const sealedTo = view.info.sealed ? pk || null : null;
  if (view.info.sealed && !sealedTo) {
    return (
      <section className="hero hero-tight">
        <h1>This link is incomplete</h1>
        <p className="lede">Part of the link is missing. Copy the whole link you were sent, including everything after the # sign.</p>
      </section>
    );
  }
  return (
    <>
      <section className="hero hero-tight">
        <h1>Someone asked you for a secret</h1>
        <p className="lede">Your answer is locked on your device before it is sent. Only the person who asked can open it.</p>
      </section>
      <div className="surface-card">
      <RequestSubmitForm
        token={token!}
        label={view.info.label}
        note={view.info.note}
        expired={view.info.state === 'used'}
        expiresAt={view.info.expiresAt}
        sealedTo={sealedTo}
      />
      </div>
    </>
  );
}
