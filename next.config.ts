import { execSync } from 'child_process';
import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';
import { securityHeaders } from './lib/security-headers';

function getCommitSha(): string {
  // GitHub Actions sets GITHUB_SHA; Cloudflare Workers Builds sets WORKERS_CI_COMMIT_SHA.
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  if (process.env.WORKERS_CI_COMMIT_SHA) return process.env.WORKERS_CI_COMMIT_SHA;
  try {
    return execSync('git rev-parse HEAD').toString().trim();
  } catch {
    return 'unknown';
  }
}

// Where `wrangler dev` serves the API during local development.
const DEV_API_ORIGIN = process.env.DEV_API_ORIGIN || 'http://localhost:8787';

export default function config(phase: string): NextConfig {
  const base: NextConfig = {
    reactStrictMode: true,
    env: {
      NEXT_PUBLIC_COMMIT_SHA: getCommitSha(),
      NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
    },
  };

  if (phase === PHASE_DEVELOPMENT_SERVER) {
    // Mirrors production: the Worker owns /api and the single-use link pages.
    return {
      ...base,
      async rewrites() {
        return [
          { source: '/api/version', destination: '/version.json' },
          { source: '/api/:path*', destination: `${DEV_API_ORIGIN}/api/:path*` },
          { source: '/secret/:id', destination: '/secret' },
          { source: '/request/:token', destination: '/request' },
        ];
      },
      async headers() {
        return [{
          source: '/(.*)',
          headers: Object.entries(securityHeaders({ dev: true })).map(([key, value]) => ({ key, value })),
        }];
      },
    };
  }

  // Production: a fully static site in out/. Headers come from out/_headers, written by
  // scripts/write-headers.mts; the API runs in the Cloudflare Worker (worker/index.ts).
  return { ...base, output: 'export' };
}
