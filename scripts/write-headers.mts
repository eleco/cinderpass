// Runs after `next build` (static export): writes out/_headers, which Cloudflare applies to
// every static file. Run with Node directly; it strips the TypeScript types itself.
import { existsSync, writeFileSync } from 'node:fs';
import nextEnv from '@next/env';
import { renderHeadersFile } from '../lib/security-headers.ts';

// Same .env files `next build` read, for the APP_URL check below.
nextEnv.loadEnvConfig(process.cwd(), false);

if (!existsSync('out')) throw new Error('out/ is missing: run `next build` first.');

// metadataBase, canonical URLs and the sitemap were rendered from this at build time;
// a deploy without it would advertise http://localhost:3000.
if (!process.env.APP_URL && !process.env.NEXT_PUBLIC_APP_URL && !process.env.ALLOW_LOCALHOST_BUILD) {
  throw new Error('Set APP_URL (e.g. https://www.cinderpass.com) for production builds.');
}

writeFileSync('out/_headers', renderHeadersFile());
console.log('Wrote out/_headers');
