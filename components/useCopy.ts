'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const COPY_FAILED = 'Could not copy automatically. Select the text above and copy it.';

export function useCopy() {
  const [copiedKey, setCopiedKey] = useState('');
  const [copyError, setCopyError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const copy = useCallback(async (text: string, key = 'default') => {
    setCopyError('');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      if (timer.current) clearTimeout(timer.current);
      setCopiedKey(key);
      timer.current = setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      setCopiedKey('');
      setCopyError(COPY_FAILED);
    }
  }, []);

  return { copied: Boolean(copiedKey), copiedKey, copyError, copy };
}
