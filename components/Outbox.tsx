'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  forgetRequest, forgetSent, listRequests, listSent, OUTBOX_EVENT, type RequestEntry, type SentEntry,
} from '@/lib/outbox';
import { openAnswer } from '@/lib/sealed';
import { useCopy } from './useCopy';

type SecretState =
  | { state: 'unknown' | 'forbidden' }
  | { state: 'opened' | 'destroyed' | 'expired'; at: number }
  | { state: 'locked'; attempts: number }
  | { state: 'waiting'; expiresAt: number; attempts: number };
type RequestState =
  | { state: 'unknown' | 'forbidden' | 'opened' | 'expired' | 'destroyed' }
  | { state: 'waiting'; expiresAt: number }
  | { state: 'answered'; answeredAt: number };

const POLL_MS = 30_000;
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function secretLine(status: SecretState | undefined): { text: string; tone: string } {
  if (!status) return { text: 'Checking…', tone: 'muted' };
  switch (status.state) {
    case 'opened': return { text: `Opened ${when(status.at)}`, tone: 'success' };
    case 'destroyed': return { text: `Deleted by you ${when(status.at)}`, tone: 'muted' };
    case 'expired': return { text: 'Expired without being opened', tone: 'muted' };
    case 'locked': return { text: `Locked after ${status.attempts} wrong passwords. Someone tried to guess it.`, tone: 'error' };
    case 'waiting': {
      const tries = status.attempts
        ? ` · ${status.attempts} wrong password ${status.attempts === 1 ? 'try' : 'tries'}`
        : '';
      return { text: `Not opened yet${tries} · deleted ${when(status.expiresAt)} if unopened`, tone: status.attempts ? 'error' : 'muted' };
    }
  }
  return { text: 'No longer tracked', tone: 'muted' };
}

function requestLine(status: RequestState | undefined): { text: string; tone: string } {
  if (!status) return { text: 'Checking…', tone: 'muted' };
  switch (status.state) {
    case 'answered': return { text: `Answer received ${when(status.answeredAt)}`, tone: 'success' };
    case 'waiting': return { text: `Waiting for their answer · link works until ${when(status.expiresAt)}`, tone: 'muted' };
    case 'opened': return { text: 'The answer was shown once and is now deleted', tone: 'muted' };
    case 'destroyed': return { text: 'Cancelled by you', tone: 'muted' };
    case 'expired': return { text: 'Expired without an answer', tone: 'muted' };
  }
  return { text: 'No longer tracked', tone: 'muted' };
}

export function Outbox() {
  const [sent, setSent] = useState<SentEntry[]>([]);
  const [requests, setRequests] = useState<RequestEntry[]>([]);
  const [secretStates, setSecretStates] = useState<Record<string, SecretState>>({});
  const [requestStates, setRequestStates] = useState<Record<string, RequestState>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const baseTitle = useRef('');
  const { copiedKey, copyError, copy } = useCopy();
  const [failedCopyToken, setFailedCopyToken] = useState('');

  async function copyAnswer(token: string, text: string) {
    setFailedCopyToken(token);
    await copy(text, token);
  }

  // Removing a waiting or answered row throws away the private key needed to read the answer.
  function removeRequest(entry: RequestEntry) {
    const status = requestStates[entry.token];
    const waiting = !status || status.state === 'waiting';
    const hasAnswer = status?.state === 'answered' || answers[entry.token] !== undefined;
    if (waiting && !window.confirm('Remove this from the list? The request link stays open, but you won\'t be able to read the answer. Use "Cancel request" to close the link instead.')) {
      return;
    }
    if (hasAnswer && !window.confirm('Remove this from the list? The answer can\'t be shown again after that.')) {
      return;
    }
    forgetRequest(entry.token);
  }

  const refresh = useCallback(async () => {
    const sentNow = listSent();
    const requestsNow = listRequests();
    setSent(sentNow);
    setRequests(requestsNow);
    if (!sentNow.length && !requestsNow.length) return;
    try {
      const response = await fetch('/api/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          secrets: sentNow.map(({ id, destroyToken }) => ({ id, destroyToken })),
          requests: requestsNow.map(({ token, ownerToken }) => ({ token, ownerToken })),
        }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        secrets: ({ id: string } & SecretState)[]; requests: ({ token: string } & RequestState)[];
      };
      setSecretStates(Object.fromEntries(data.secrets.map((s) => [s.id, s])));
      setRequestStates(Object.fromEntries(data.requests.map((r) => [r.token, r])));
    } catch {
      /* offline: keep the last known states */
    }
  }, []);

  useEffect(() => {
    baseTitle.current = document.title;
    refresh();
    const onChange = () => refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener(OUTBOX_EVENT, onChange);
    window.addEventListener('storage', onChange);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, POLL_MS);
    return () => {
      window.removeEventListener(OUTBOX_EVENT, onChange);
      window.removeEventListener('storage', onChange);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [refresh]);

  // A waiting answer shows in the tab title, so it is noticed from another tab.
  const waitingAnswers = Object.values(requestStates).filter((r) => r.state === 'answered').length;
  useEffect(() => {
    if (!baseTitle.current) return;
    document.title = waitingAnswers ? `(${waitingAnswers}) Answer received · ${baseTitle.current}` : baseTitle.current;
  }, [waitingAnswers]);

  async function deleteSecret(entry: SentEntry) {
    const response = await fetch(`/api/secrets/${entry.id}/destroy`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ destroyToken: entry.destroyToken }),
    }).catch(() => null);
    if (!response?.ok) setErrors((e) => ({ ...e, [entry.id]: 'Could not delete it. It may already be opened.' }));
    refresh();
  }

  async function cancelRequest(entry: RequestEntry) {
    setErrors((e) => ({ ...e, [entry.token]: '' }));
    const response = await fetch(`/api/requests/${entry.token}/destroy`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ownerToken: entry.ownerToken }),
    }).catch(() => null);
    if (!response?.ok) setErrors((e) => ({ ...e, [entry.token]: 'Could not cancel it. It may already be closed.' }));
    refresh();
  }

  async function showAnswer(entry: RequestEntry) {
    setErrors((e) => ({ ...e, [entry.token]: '' }));
    try {
      const response = await fetch(`/api/requests/${entry.token}/answer`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ ownerToken: entry.ownerToken }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open the answer');
      const plaintext = await openAnswer(data, entry.privateKey);
      setAnswers((a) => ({ ...a, [entry.token]: plaintext }));
    } catch (error) {
      setErrors((e) => ({ ...e, [entry.token]: error instanceof Error ? error.message : 'Could not open the answer' }));
    }
    refresh();
  }

  if (!sent.length && !requests.length) return null;

  return (
    <section className="outbox" aria-labelledby="outbox-heading" id="your-links">
      <h2 id="outbox-heading">Your links <span className="outbox-where">· on this device</span></h2>
      <p className="outbox-note">
        Only the link&rsquo;s id and delete code are kept here, never the message.
      </p>
      <div className="outbox-rows">
        {requests.map((entry) => {
          const status = requestStates[entry.token];
          const line = requestLine(status);
          const answer = answers[entry.token];
          return (
            <div key={entry.token} className="outbox-row" data-testid="outbox-request">
              <strong>You asked for: {entry.label}</strong>
              <div className={`small ${line.tone}`}>{line.text}</div>
              {answer !== undefined ? (
                <div className="output stack">
                  <div className="small muted">Here it is. It has been deleted from our server, so copy it now.</div>
                  <div className="code">{answer}</div>
                  <div className="outbox-actions">
                    <button type="button" className="mini" onClick={() => copyAnswer(entry.token, answer)}>
                      {copiedKey === entry.token ? '✓ Copied' : 'Copy answer'}
                    </button>
                  </div>
                  {copyError && failedCopyToken === entry.token ? <div className="small error">{copyError}</div> : null}
                </div>
              ) : null}
              {errors[entry.token] ? <div className="small error">{errors[entry.token]}</div> : null}
              <div className="outbox-actions">
                {status?.state === 'answered' && answer === undefined ? (
                  <>
                    <button type="button" className="mini mini-primary" onClick={() => showAnswer(entry)}>Show answer</button>
                    <span className="small muted outbox-hint">It can be shown once, so copy it then.</span>
                  </>
                ) : null}
                {status?.state === 'waiting' ? (
                  <button type="button" className="mini mini-danger" onClick={() => cancelRequest(entry)}>Cancel request</button>
                ) : null}
                <button type="button" className="mini" onClick={() => removeRequest(entry)}>Remove from list</button>
              </div>
            </div>
          );
        })}
        {sent.map((entry) => {
          const status = secretStates[entry.id];
          const line = secretLine(status);
          return (
            <div key={entry.id} className="outbox-row" data-testid="outbox-secret">
              <strong>{entry.title}</strong>
              <div className={`small ${line.tone}`}>{line.text}</div>
              {errors[entry.id] ? <div className="small error">{errors[entry.id]}</div> : null}
              <div className="outbox-actions">
                {status?.state === 'waiting' || status?.state === 'locked' ? (
                  <button type="button" className="mini mini-danger" onClick={() => deleteSecret(entry)}>Delete</button>
                ) : null}
                <button type="button" className="mini" onClick={() => forgetSent(entry.id)}>Remove from list</button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
