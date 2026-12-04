// Checks the live site, including the Cloudflare settings that live outside this repo
// (README, "Cloudflare dashboard settings"). Run after a deploy or a dashboard change:
//   npm run check:live                      (checks https://www.cinderpass.com)
//   npm run check:live -- https://example.org   (a fork's canonical origin)
import { execSync } from 'node:child_process';

const site = new URL(process.argv[2] ?? 'https://www.cinderpass.com');
const apex = site.hostname.replace(/^www\./, '');
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

const head = (url: string) => fetch(url, { redirect: 'manual' });
// A failed request (DNS, TLS, timeout) becomes a failed check, not a crash.
const get = (url: string | URL) => fetch(url).catch((error) => {
  console.log(`      ${url}: ${error.cause?.code ?? error.message}`);
  return new Response(null, { status: 599 });
});

async function redirects(name: string, from: string, to: string) {
  try {
    const res = await head(from);
    const location = res.headers.get('location') ?? '';
    check(name, res.status >= 301 && res.status <= 308 && location === to, `${res.status} -> ${location || 'no redirect'}`);
  } catch (error) {
    check(name, false, String(error));
  }
}

// Dashboard: Always Use HTTPS.
await redirects('http www redirects to https', `http://${site.host}/faq`, `https://${site.host}/faq`);
if (apex !== site.hostname) {
  // Dashboard: Always Use HTTPS, then the root-to-www Redirect Rule.
  const http = await head(`http://${apex}/`).catch(() => null);
  check('http root redirects (to https or www)', Boolean(http && http.status >= 301 && http.status <= 308),
    http ? `${http.status} -> ${http.headers.get('location') ?? 'no redirect'}` : 'no response');
  await redirects('https root redirects to www, keeping path and query',
    `https://${apex}/faq?utm_source=check`, `https://${site.host}/faq?utm_source=check`);
}

// Repo: static pages with security headers (out/_headers).
const home = await get(site);
check('home page loads', home.status === 200, String(home.status));
check('CSP header present', (home.headers.get('content-security-policy') ?? '').includes("default-src 'self'"));
check('HSTS header present', (home.headers.get('strict-transport-security') ?? '').includes('max-age='));

// Repo: the Worker (link-page shells and API).
const shell = await get(new URL('/secret/check123', site));
check('secret link page served uncached', shell.status === 200 && shell.headers.get('cache-control') === 'no-store',
  `${shell.status}, cache-control: ${shell.headers.get('cache-control')}`);
const meta = await get(new URL('/api/retrieve/check123', site));
check('API answers (unknown secret -> 404)', meta.status === 404, String(meta.status));

const version = await get(new URL('/api/version', site)).then((r) => r.json()).catch(() => null) as { commit?: string } | null;
let local = '';
try { local = execSync('git rev-parse HEAD').toString().trim(); } catch { /* not a checkout */ }
check('deployed commit reported', Boolean(version?.commit && version.commit !== 'unknown'), version?.commit);
if (local && version?.commit && version.commit !== local) {
  console.log(`note  deployed commit differs from this checkout (${local.slice(0, 7)})`);
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
