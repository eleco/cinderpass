'use client';

import { useEffect, useState } from 'react';

export function readHashParam(name: string): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.hash.slice(1)).get(name) || '';
}

// Reads a parameter from the URL #fragment (which never reaches the server) and
// updates if the visitor pastes the missing #... tail into the same tab.
// Returns null until hydrated, then the parameter value or '' when absent.
export function useHashParam(name: string): string | null {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setValue(readHashParam(name));
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [name]);
  return value;
}
