# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Cinderpass, please report it responsibly.

**Do not open a public GitHub issue for security vulnerabilities.**

Instead, open a [private security advisory](https://github.com/eleco/cinderpass/security/advisories/new) on GitHub, or email the maintainer directly via the contact on the GitHub profile.

Include as much detail as possible:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix if you have one

You will receive a response within 72 hours. If the report is confirmed, a fix will be prioritised and you will be credited in the advisory unless you prefer to remain anonymous.

## Scope

The following are in scope:

- `cinderpass.com`, `www.cinderpass.com` and all other subdomains
- The Cinderpass web application (this repository)
- The API endpoints under `/api/`

The following are out of scope:

- Denial of service attacks
- Social engineering
- Physical security

## Security Model

Cinderpass encrypts secrets before upload, keeping plaintext and decryption keys out of
normal server storage. This does not protect a browser from a compromised server serving
malicious JavaScript, browser extensions, or a compromised device.

- Payload encryption uses browser-generated random AES-256-GCM keys and 96-bit IVs. Share QR
  codes are rendered locally as inline SVGs and native share-sheet actions use the browser's
  `navigator.share` API, so URL fragments never pass through third-party QR or sharing services.
- New protected links mask that key with an HKDF expansion of PBKDF2-SHA256 (600,000
  iterations, server-stored salt). The masked key has no authentication tag, so a link
  holder cannot test passphrase guesses offline.
- A verifier derived independently from the same PBKDF2 output authorizes server retrieval.
  A single atomic Redis script serializes verification, the five-failure lockout, and the
  burn. The server stores the verifier and destroy token only as SHA-256 hashes. Offline
  guessing requires both the link and a copy of the stored data, so strong passphrases are
  still recommended.
- Sealed request answers: the requester's browser generates a P-256 key pair; the public key
  travels in the request link's fragment and the private key stays in the requester's
  localStorage. The responder encrypts with an ephemeral ECDH key, HKDF-SHA256 (salt: the
  ephemeral public key) and AES-256-GCM. Fetching the answer or cancelling the request
  requires an owner token whose SHA-256 hash the server stores; the request and any unread
  answer are deleted when fetched or cancelled. A server that swapped
  the public key would need to alter the link's fragment, which it never receives.
- Read receipts store, per secret, the destroy-token hash, expiry and the time it was opened
  or deleted, for 7 days after expiry. Status is returned only to the destroy-token holder.
- Retrieval and destruction delete the stored secret, and its linked request, from Redis.
  Expiry is enforced immediately and Redis deletes expired keys itself. A marker recording why
  a link closed (no payload, no metadata) remains for 24 hours to show the right message.
- Snapshot/backup and infrastructure-log retention are controlled by the hosting provider.
  Deleting a live key does not promise forensic erasure of historical storage.
- Retrieval commits the burn before browser decryption or successful network delivery.
  Lost responses and damaged legacy key fragments may be unrecoverable.
- Existing unversioned links retain their legacy SHA-256/XOR wrapping and 120,000-iteration
  PBKDF2 verifier. They remain readable until expired or consumed; recreate them to upgrade.

The full source is public. The build commit is informational provenance, not cryptographic
attestation that the server is serving that source. See the README for protocol and deployment details.
