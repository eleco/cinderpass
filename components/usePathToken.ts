'use client';

import { useEffect, useState } from 'react';

// The single-use link pages are static shells served for /secret/<id> and /request/<token>
// (see worker/index.ts), so the id comes from the address bar, not from a server render.
// Returns null until hydrated, then the token or '' when the path is malformed.
export function usePathToken(prefix: 'secret' | 'request'): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    const match = new RegExp(`^/${prefix}/([A-Za-z0-9_-]{1,64})/?$`).exec(window.location.pathname);
    setToken(match ? match[1] : '');
  }, [prefix]);
  return token;
}
