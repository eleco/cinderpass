'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { qrSvgData } from '@/lib/qr';
import { useCopy } from './useCopy';

// Opens the sender's own mail app with the link filled in; nothing goes through our server.
function mailtoHref(title: string, url: string) {
  const body = `Here's a one-time link. It opens once, then it's deleted:\n\n${url}`;
  return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

export function ShareActions({
  url,
  shareTitle,
  qrHint = 'Scan with a phone camera. Made in your browser, never sent anywhere.',
  onDestroy,
  destroyLabel,
  emphasis = false,
}: {
  url: string;
  shareTitle: string;
  qrHint?: string;
  onDestroy?: () => void;
  destroyLabel?: string;
  /** The link was just made: Copy is the main action, and Delete steps back to a quiet link. */
  emphasis?: boolean;
}) {
  const { copied, copyError, copy } = useCopy();
  const [canShare, setCanShare] = useState(false);
  const [shareError, setShareError] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const qrId = useId();

  useEffect(() => {
    setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  useEffect(() => {
    setQrOpen(false);
    setShareError('');
  }, [url]);

  const qr = useMemo(() => {
    if (!qrOpen || !url) return null;
    try {
      return qrSvgData(url);
    } catch {
      return null;
    }
  }, [qrOpen, url]);

  async function share() {
    setShareError('');
    try {
      await navigator.share({ title: shareTitle, url });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      setShareError('Could not open the share menu. Use Copy link instead.');
    }
  }

  return (
    <>
      <div className="copy-row">
        <button type="button" className={emphasis ? 'copy-main' : 'secondary'} onClick={() => copy(url)}>
          {copied ? '✓ Copied' : 'Copy link'}
        </button>
        {canShare ? (
          <button type="button" className="secondary" onClick={share}>
            Share link
          </button>
        ) : null}
        {emphasis ? (
          <a className="button-secondary" href={mailtoHref(shareTitle, url)}>Email link</a>
        ) : null}
        <button
          type="button"
          className="secondary"
          aria-expanded={qrOpen}
          aria-controls={qrId}
          onClick={() => setQrOpen((open) => !open)}
        >
          QR code
        </button>
        {onDestroy && destroyLabel ? (
          <button type="button" className={emphasis ? 'text-danger' : 'danger'} onClick={onDestroy}>
            {destroyLabel}
          </button>
        ) : null}
      </div>
      {copyError ? <p className="small error">{copyError}</p> : null}
      {shareError ? <p className="small error">{shareError}</p> : null}
      {qrOpen && qr ? (
        <div id={qrId} className="qr-panel" data-testid="qr-panel">
          <svg
            className="qr-svg"
            viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
            role="img"
            aria-label="QR code for this link"
          >
            <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#ffffff" />
            <path d={qr.path} fill="#1b2233" shapeRendering="crispEdges" />
          </svg>
          <p className="field-hint flush">{qrHint}</p>
        </div>
      ) : null}
    </>
  );
}
