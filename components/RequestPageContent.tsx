'use client';

import { useEffect, useState } from 'react';
import { RequestSubmitForm } from './forms';
import { usePathToken } from './usePathToken';

type RequestInfo = { state: 'open' | 'used'; label: string; note: string | null; expiresAt: string };

type View =
  | { kind: 'loading' }
  | { kind: 'notice'; title: string; body: string; retry?: boolean }
  | { kind: 'open'; info: RequestInfo };

const NOT_FOUND = { kind: 'notice', title: 'Request not found', body: "This link doesn't work. It may have been mistyped or removed." } as const;

export function RequestPageContent() {
  const token = usePathToken('request');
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
        setView({ kind: 'open', info: (await response.json()) as RequestInfo });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setView({ kind: 'notice', title: 'Could not load this request', body: 'Check your connection and try again.', retry: true });
      });
    return () => controller.abort();
  }, [token, attempt]);

  if (view.kind === 'loading') return <p className="muted">Loading…</p>;
  if (view.kind === 'notice') {
    return (
      <>
        <h1>{view.title}</h1>
        <p className="muted">{view.body}</p>
        {view.retry ? <button type="button" className="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</button> : null}
      </>
    );
  }
  return (
    <>
      <h1>Someone asked you for a secret</h1>
      <p className="muted">Your answer is locked on your device before it is sent. Only the person who asked can open it.</p>
      <RequestSubmitForm
        token={token!}
        label={view.info.label}
        note={view.info.note}
        expired={view.info.state === 'used'}
        expiresAt={view.info.expiresAt}
      />
    </>
  );
}
