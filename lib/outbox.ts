// What this browser remembers about the links it made, so it can show read receipts and
// collect request answers. Kept only in localStorage. It never holds a secret or the key in
// a secret link: a sent entry is the id, its delete token and the (unencrypted) title.
// A request entry also holds the private key its answer is encrypted to.

export type SentEntry = { id: string; destroyToken: string; title: string; createdAt: number; expiresAt: number };
export type RequestEntry = {
  token: string; ownerToken: string; privateKey: JsonWebKey; label: string; createdAt: number; expiresAt: number;
};

const SENT = 'cinderpass:sent';
const REQUESTS = 'cinderpass:requests';
export const OUTBOX_EVENT = 'cinderpass:outbox';
const MAX_ENTRIES = 25;
// Matches the server: receipts are kept 7 days past expiry, answers 7 days after arrival.
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function read<T>(key: string): T[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function write<T extends { expiresAt: number }>(key: string, entries: T[]) {
  const now = Date.now();
  const kept = entries.filter((entry) => entry.expiresAt + KEEP_MS * 2 > now).slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    /* storage full or blocked: receipts are a convenience, never required */
  }
  window.dispatchEvent(new Event(OUTBOX_EVENT));
}

export const listSent = () => read<SentEntry>(SENT);
export const listRequests = () => read<RequestEntry>(REQUESTS);

export const rememberSent = (entry: SentEntry) => write(SENT, [entry, ...listSent().filter((e) => e.id !== entry.id)]);
export const rememberRequest = (entry: RequestEntry) =>
  write(REQUESTS, [entry, ...listRequests().filter((e) => e.token !== entry.token)]);

export const forgetSent = (id: string) => write(SENT, listSent().filter((e) => e.id !== id));
export const forgetRequest = (token: string) => write(REQUESTS, listRequests().filter((e) => e.token !== token));
