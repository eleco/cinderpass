// Emitted as out/version.json by the static export; the Worker serves it at /api/version.
export const dynamic = 'force-static';

export function GET() {
  return Response.json({
    commit: process.env.NEXT_PUBLIC_COMMIT_SHA ?? 'unknown',
    buildTime: process.env.NEXT_PUBLIC_BUILD_TIME ?? null,
    repo: 'https://github.com/eleco/cinderpass',
  });
}
