# Cinderpass

**Send a secret that disappears after it is read.**

**Try it: [www.cinderpass.com](https://www.cinderpass.com)** · free, no account

Cinderpass is for handing over a door code, a Wi-Fi password, an API key or a recovery code without
leaving it in a chat thread, an inbox or a ticket. Secrets are encrypted in the browser before they
reach the server. The server never sees the plaintext or the decryption key.

---

## How it works

1. **Encrypt in the browser** — the secret is encrypted with AES-256-GCM before it leaves the sender's device.
2. **Key stays in the URL** — the decryption key fragment is appended after `#` in the share link. Browsers do not send URL fragments to servers, so Cinderpass cannot decrypt the secret.
3. **One read, then gone** — the first successful retrieval atomically deletes the encrypted payload and sensitive metadata from storage before returning the ciphertext to one recipient. Concurrent requests are serialized; only one wins.
4. **Passphrase layer** — with a passphrase, the key in the link is masked with a value derived from the passphrase (PBKDF2-SHA256, 600,000 iterations, then HKDF). The mask is deliberately unauthenticated, so the link alone gives no way to test guesses offline. The server checks a separately derived verifier and locks the secret after five failed attempts, without consuming it.

---

## Features

- One-time secret links with configurable TTL (1h / 24h / 7d)
- Request flow — ask someone for a secret; their answer is encrypted in their browser to a P-256
  key pair whose private half stays in yours (ECDH + HKDF + AES-256-GCM) and comes straight back
  to your page
- Read receipts — the browser that made a link can see when it was opened, how many wrong
  passphrases were tried, or that it expired (no account; only ids and owner tokens are kept,
  in localStorage)
- Optional passphrase protection with server-side brute-force lockout
- Frictionless sharing — native device share sheet (`navigator.share`) and built-in browser-rendered SVG QR codes for in-person or laptop-to-phone handoffs, keeping URL keys off external QR sites
- Manual destroy — burn a secret before anyone opens it, or cancel an open request link
- Per-client rate limiting on every API endpoint
- Expired payloads and requests are deleted automatically by Redis key expiry; no cron job
- Build provenance — footer badge links to the exact deployed commit
- Collapsible security model explainer on the reveal page

---

## Security model

| Layer | Detail |
|---|---|
| Encryption | AES-256-GCM, performed in the browser via Web Crypto API |
| Key storage | URL fragment only — never sent to the server; QR codes and share-sheet handoffs are generated locally in the browser |
| Passphrase | Versioned PBKDF2-SHA256 (600k iterations) + HKDF into an unauthenticated key mask and an independent verifier; five failed server checks lock the secret |
| Burn mechanism | One atomic Redis script per retrieval — verification, attempts, and deletion are serialized |
| Transport | HTTPS only: Cloudflare redirects HTTP, and the HSTS header pins browsers to HTTPS |
| Headers | CSP (`connect-src 'self'`: no third-party scripts, trackers or analytics), HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy |
| Input validation | Ciphertext and IV validated for canonical base64 format, IV length (12 bytes), max size (64 KB ciphertext, 100 KB request body), and v2 passphrase salt/verifier format; ids and tokens restricted to base64url |
| Rate limiting | Per endpoint and client IP (10–30 requests a minute) with Cloudflare's rate-limiting binding; approximate, not a hard abuse limit |

The server stores ciphertext, IV, title, expiry, and hashes of the destroy token and passphrase verifier. It cannot reconstruct the plaintext without the key fragment, which it never receives.

---


## Payload lifecycle and security upgrade

Cinderpass stores data in Redis (Upstash). A secret is one hash key whose expiry is set to the
link's TTL, so Redis deletes expired payloads itself. Retrieval and manual destruction delete the
key in the same atomic script that verifies the request, and the linked request (label and note)
is deleted right after. What remains is a small marker saying why the link closed (`opened`,
`destroyed` or `expired`), used to show the right message; it holds no payload and expires
24 hours after the link closes. A receipt (`secret:<id>:receipt`: destroy-token hash, expiry,
and the time it was opened or deleted, no payload) is kept for 7 days after expiry so the sender
can see what happened. Answers to sealed requests are stored on the request key (ciphertext, IV,
the responder's ephemeral public key) for up to 7 days, until the requester opens them or cancels
the request. Destroy
tokens, owner tokens and passphrase verifiers are stored only as SHA-256 hashes. Retrieval burns before the network response and browser decryption: a lost
response or damaged legacy key can make the secret unrecoverable.

Deletion here means removal from the live store: provider backups or snapshots, provider logs,
and copies held by recipients have separate retention policies.

New protected links store a random 16-byte salt on the server as `v2.<base64-salt>`. The
browser derives a master secret with PBKDF2-SHA256 (600,000 iterations) and expands it with
HKDF-SHA256 (empty salt) into two independent 32-byte values:

- `cinderpass:verifier:v2` → the verifier sent to the server, which stores and compares only its SHA-256 hash;
- `cinderpass:key-mask:v2` → a mask that never leaves the browser.

The fragment is `v2.<base64(key XOR mask)>`. It carries no authentication tag, so every
passphrase guess yields a plausible key. A guess can only be tested against the ciphertext,
which the server releases after a correct verifier, so the link alone gives no offline
oracle. Never send the mask or reuse the verifier as key material.

Unversioned fragments and verifier salts are read for compatibility: old protected links
retain SHA-256/XOR wrapping and 120,000-iteration verification until consumed or expired.
They cannot be upgraded without their key and passphrase; recreate sensitive existing links
for the new protection. Old open browser tabs should be refreshed after deployment.

Malformed fragments are rejected locally before the burn request. Passphrase correctness is
checked only by the server: five incorrect proofs lock the secret, even across concurrent
requests and different application instances, and a wrong passphrase never burns it.
Offline guessing requires both the link and a copy of the stored data (salt and ciphertext); use a strong passphrase against that case.
Browser encryption protects stored data, not against a compromised server serving malicious
JavaScript or a compromised recipient device.

## Local setup

The site is a static Next.js export; the API is a Cloudflare Worker (`worker/`). Run both:

```bash
npm install
cp .dev.vars.example .dev.vars   # fill in KV_REST_API_URL and KV_REST_API_TOKEN
npm run dev:api                  # wrangler dev: the API on http://localhost:8787
npm run dev                      # next dev on http://localhost:3000, proxies /api to wrangler
```

`npm run preview` builds the production site and serves it exactly as Cloudflare will
(static files, `_headers` and the Worker) with `wrangler dev` on http://localhost:8787. Set
`APP_URL=http://localhost:8787` for it, so share links point at the preview.

For local development without an Upstash account, run the two containers from the Testing
section and put `KV_REST_API_URL=http://localhost:8079` and `KV_REST_API_TOKEN=test-token` in
`.dev.vars`.

Environment variables:

| Variable | Where | Description |
|---|---|---|
| `KV_REST_API_URL` | Worker secret; `.dev.vars` locally | Upstash Redis REST URL (`UPSTASH_REDIS_REST_URL` also works) |
| `KV_REST_API_TOKEN` | Worker secret; `.dev.vars` locally | Upstash Redis REST token (`UPSTASH_REDIS_REST_TOKEN` also works) |
| `APP_URL` | Build environment, and `vars` in `wrangler.jsonc` | Canonical public base URL. At build time it sets metadata, canonical links and the sitemap (production builds fail without it); at runtime it builds share links. `NEXT_PUBLIC_APP_URL` is accepted as an older alias |

---

## Testing

```bash
npm test             # unit and component tests (also run by every build)
npm run typecheck    # TypeScript, including the Worker and scripts
```

The integration suite runs the storage scripts against a real Redis behind Upstash's REST
protocol. It flushes that database, requires a localhost URL, and is skipped when
`TEST_REDIS_URL` is unset:

```bash
docker network create cp-test
docker run -d --rm --name cp-redis --network cp-test redis:7-alpine
docker run -d --rm --name cp-srh --network cp-test -p 8079:80 -e SRH_MODE=env \
  -e SRH_TOKEN=test-token -e SRH_CONNECTION_STRING=redis://cp-redis:6379 hiett/serverless-redis-http
TEST_REDIS_URL=http://localhost:8079 npm test
```

The browser tests (`e2e/`, Playwright) use the site the way people do. Separate browser
sessions play the sender and the recipient: create a secret, open it once, see it gone; a
passphrase with a wrong then a right guess; deleting before it is opened; answering a request
link; and a damaged link that must not burn the secret. They also watch the network traffic to
check that the plaintext and passphrase never leave the sender's browser and that the key in the
link never reaches the server, and they fail on any browser console error, including CSP
violations. They use the target site's database, and open or delete everything they create:

```bash
npx playwright install chromium                          # once
npm run test:e2e                                         # against npm run preview (started if needed)
BASE_URL=https://www.cinderpass.com npm run test:e2e     # against production
```

The API smoke test (`__tests__/e2e`, Vitest) calls the API directly, with the same client-side
encryption, and also checks rate limiting. It is skipped unless `PREVIEW_URL` is set:

```bash
PREVIEW_URL=http://localhost:8787 npx vitest run __tests__/e2e
PREVIEW_URL=https://www.cinderpass.com npx vitest run __tests__/e2e
```

`npm run check:live` checks the live site's redirects, HTTPS, headers, Worker routes and deployed
commit (see Deploy).

---

## Deploy

Production runs on Cloudflare Workers (`wrangler.jsonc`, Worker `cinderpass`, custom domain
`www.cinderpass.com`). Everything except `/api/*`, `/secret/*` and `/request/*` is a static file
from `out/`, served by Cloudflare without running the Worker. Redis is a standalone Upstash database.

### Cloudflare dashboard settings

`wrangler.jsonc` covers the Worker, its assets, rate limits and the `www` custom domain. These
zone settings are not managed by Wrangler; they live in the Cloudflare dashboard (zone
`cinderpass.com`, nameservers at GoDaddy point to Cloudflare). Keep this list in sync with it:

| Where | Setting |
|---|---|
| DNS → Records | `A  cinderpass.com  192.0.2.1`, **Proxied**: a placeholder so the root domain passes through Cloudflare for the redirect below; it never receives traffic |
| DNS → Records | `www` is created by the Worker's custom domain on deploy; do not add it by hand |
| DNS → Records | `TXT cinderpass.com "google-site-verification=…"` (Search Console) and `TXT _dmarc "v=DMARC1; p=quarantine; …"`, both DNS only |
| Rules → Redirect Rules | "Root to www": wildcard `https://cinderpass.com/*` → `https://www.cinderpass.com/${1}`, 301, preserve query string |
| SSL/TLS → Edge Certificates | **Always Use HTTPS**: on |
| Security → WAF → Rate limiting rules | Optional: `/api/` paths, 30 requests per 10 s per IP, block 10 s; stops floods before the Worker runs |

`npm run check:live` verifies the live site, including the redirects and HTTPS settings above.

### One-time setup

1. Recreate the dashboard settings above (and point the domain's nameservers at Cloudflare).
2. `npx wrangler login`, then `npx wrangler secret put KV_REST_API_URL` and
   `npx wrangler secret put KV_REST_API_TOKEN` (or pass them with `wrangler deploy --secrets-file`).

Each deploy, from a clean checkout so Git-ignored local `.env*` files cannot change the build:

```bash
git worktree add --detach ../cinderpass-deploy main && cd ../cinderpass-deploy
npm ci
APP_URL=https://www.cinderpass.com npm run deploy
cd - && git worktree remove ../cinderpass-deploy
```

`npm run deploy` then verifies the live site automatically (`postdeploy`, which runs
`npm run verify:live`): it waits until `/api/version` reports the commit just deployed, runs
`check:live`, then runs the browser tests against production. If verification fails, the new
version is already live: roll back with `npx wrangler rollback` (pick the previous version),
then investigate. `APP_URL=https://www.cinderpass.com npm run verify:live` re-runs the checks
on their own.

The build bakes in the commit SHA (from `git rev-parse HEAD`, or `GITHUB_SHA` /
`WORKERS_CI_COMMIT_SHA` in CI), shown in the footer and at `/api/version`. With Cloudflare
Workers Builds (Git integration), set the build command to `npm run build`, the deploy command to
`npx wrangler deploy`, and `APP_URL` as a build variable. There are no migrations or scheduled
jobs.

Rate limits use Cloudflare's rate-limiting binding (`ratelimits` in `wrangler.jsonc`), keyed per
endpoint and client IP from `CF-Connecting-IP`, which Cloudflare sets at its edge; other forwarding
headers are ignored because clients control them. Counters live in Cloudflare's memory per location
and are approximate, and rejected requests cost no Upstash commands. For heavier abuse, add a WAF
rate-limiting rule on `/api/` in the Cloudflare dashboard, which blocks before the Worker runs.

---

## API

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/secrets` | Create a secret, returns share URL and destroy token |
| `POST` | `/api/secrets/:id/destroy` | Destroy a secret using its destroy token |
| `GET` | `/api/retrieve/:id` | Fetch metadata (passphrase required, salt, title) without burning |
| `POST` | `/api/retrieve/:id` | Burn and retrieve ciphertext |
| `POST` | `/api/requests` | Create a request page; with `ownerToken` the answer comes back sealed |
| `GET` | `/api/requests/:token` | Request label, note, expiry, state and whether it is sealed |
| `POST` | `/api/requests/:token/submit` | Answer a request: `{ sealed: true, ciphertext, iv, epk }`, or a secret (older links) |
| `POST` | `/api/requests/:token/answer` | Requester fetches the sealed answer with `ownerToken`; deletes it |
| `POST` | `/api/requests/:token/destroy` | Cancel a request (and delete any unread answer) with `ownerToken` |
| `POST` | `/api/status` | Read receipts: `{ secrets: [{ id, destroyToken }], requests: [{ token, ownerToken }] }`, up to 25 each |
| `GET` | `/api/version` | Returns deployed commit SHA and build time |

Ids and tokens must be base64url (otherwise 404). Errors are JSON `{ "error": "…" }`; rate-limited
calls return 429.

---

## Stack

- [Next.js](https://nextjs.org) 16 — App Router, static export
- [Upstash Redis](https://upstash.com) — serverless Redis over HTTP; key expiry and Lua scripts
- [Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API) — browser-native AES-256-GCM encryption
- [Cloudflare Workers](https://developers.cloudflare.com/workers/) — static assets and the API Worker

---

## Roadmap

- Audit log (per-secret access history)
- Team workspaces and access control
- Email / webhook notification on open or expiry
- SSO (SAML / OIDC)
- Slack and Teams sharing shortcuts
- Self-hosted admin dashboard
- Independent security review
