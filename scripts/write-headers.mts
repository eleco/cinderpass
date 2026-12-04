// Runs after `next build` (static export): writes out/_headers, which Cloudflare applies to
// every static file. Run with Node directly; it strips the TypeScript types itself.
import { writeFileSync, existsSync } from 'node:fs';
import nextEnv from '@next/env';
import { getAnalyticsConfig, INFORMATIONAL_PATHS } from '../lib/analytics.ts';
import { headerRules, renderHeadersFile } from '../lib/security-headers.ts';

// Same .env files `next build` read, so the CSP matches what was baked into the pages.
nextEnv.loadEnvConfig(process.cwd(), false);

if (!existsSync('out')) throw new Error('out/ is missing: run `next build` first.');

// metadataBase, canonical URLs and the sitemap were rendered from this at build time;
// a deploy without it would advertise http://localhost:3000.
if (!process.env.APP_URL && !process.env.NEXT_PUBLIC_APP_URL && !process.env.ALLOW_LOCALHOST_BUILD) {
  throw new Error('Set APP_URL (e.g. https://www.cinderpass.com) for production builds.');
}

const analytics = getAnalyticsConfig(process.env);
const collectorOrigin = analytics ? new URL(analytics.endpoint).origin : null;
writeFileSync('out/_headers', renderHeadersFile(headerRules(INFORMATIONAL_PATHS, collectorOrigin)));
console.log(`Wrote out/_headers${collectorOrigin ? ` (analytics: ${collectorOrigin})` : ''}`);
