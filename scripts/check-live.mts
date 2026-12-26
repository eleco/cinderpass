// Checks the live site, including the Cloudflare settings that live outside this repo
// (README, "Cloudflare dashboard settings"). Run after a deploy or a dashboard change:
//   npm run check:live                      (checks https://www.cinderpass.com)
//   npm run check:live -- https://example.org   (a fork's canonical origin)
//   --wait-for-commit: first wait (up to 2 minutes) until the site reports this checkout's
//   commit, and fail if it never does. Used after a deploy, so the checks test the new version.
//   Then wait (up to 2 minutes more) until the home page's scripts and stylesheets are served
//   on several checks in a row: locations switch versions at different moments, and one still
//   on the old version answers new files with the 404 page (lib/asset-reload.ts).
import { execSync } from 'node:child_process';
import { assetProblem, staticAssetUrls } from '../lib/asset-check.ts';

const args = process.argv.slice(2);
const waitForCommit = args.includes('--wait-for-commit');
const site = new URL(args.find((arg) => !arg.startsWith('--')) || 'https://www.cinderpass.com');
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

let local = '';
try { local = execSync('git rev-parse HEAD').toString().trim(); } catch { /* not a checkout */ }

if (waitForCommit) {
  if (!local) throw new Error('--wait-for-commit needs a git checkout.');
  const deadline = Date.now() + 120_000;
  let served = '';
  while (Date.now() < deadline) {
    served = await fetch(new URL('/api/version', site), { cache: 'no-store' })
      .then((r) => r.json()).then((v: { commit?: string }) => v.commit ?? '').catch(() => '');
    if (served === local) break;
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  check(`site serves this checkout's commit ${local.slice(0, 7)}`, served === local, served ? `serving ${served.slice(0, 7)}` : 'no answer');
  if (served !== local) {
    console.log('\nThe new version is not live; skipping the other checks.');
    process.exit(1);
  }

  const settleBy = Date.now() + 120_000;
  const needed = 3;
  let streak = 0;
  let last = '';
  while (streak < needed && Date.now() < settleBy) {
    const html = await fetch(site, { cache: 'no-store' }).then((r) => r.text()).catch(() => '');
    const urls = staticAssetUrls(html, site.href);
    const problems = (await Promise.all(urls.map(async (url) => {
      const res = await fetch(url, { cache: 'no-store' }).catch(() => null);
      const problem = res ? assetProblem(url, res.status, res.headers.get('content-type') ?? '') : 'no answer';
      return problem && `${new URL(url).pathname}: ${problem}`;
    }))).filter(Boolean);
    if (urls.length && !problems.length) streak++;
    else { streak = 0; last = urls.length ? problems[0] : 'no scripts found on the home page'; }
    if (streak < needed) await new Promise((resolve) => setTimeout(resolve, 5_000));
  }
  check(`home page scripts and stylesheets served ${needed} times in a row`, streak >= needed, streak >= needed ? '' : last);
  if (streak < needed) {
    console.log('\nThe new version\'s files are not served everywhere yet; skipping the other checks.');
    process.exit(1);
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
check('deployed commit reported', Boolean(version?.commit && version.commit !== 'unknown'), version?.commit);
if (local && version?.commit && version.commit !== local) {
  console.log(`note  deployed commit differs from this checkout (${local.slice(0, 7)})`);
}

console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
