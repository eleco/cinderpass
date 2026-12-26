// Used by scripts/check-live.mts after a deploy: are the scripts and stylesheets a page
// loads all served, with the right type? Until every location runs the new version, some
// answer with the 404 page instead (see lib/asset-reload.ts).

// The page's own build output that breaks it when missing: scripts and stylesheets.
export function staticAssetUrls(html: string, base: string): string[] {
  const origin = new URL(base).origin;
  const urls = new Set<string>();
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(ref, base);
    if (url.origin === origin && url.pathname.startsWith('/_next/static/') && /\.(?:js|css)$/.test(url.pathname)) {
      urls.add(url.href);
    }
  }
  return [...urls];
}

// '' when the file is served as it should be, otherwise what came back ("404 text/html").
export function assetProblem(url: string, status: number, contentType: string): string {
  const type = contentType.split(';')[0].trim().toLowerCase();
  const expected = new URL(url).pathname.endsWith('.css')
    ? type === 'text/css'
    : type === 'application/javascript' || type === 'text/javascript';
  return status === 200 && expected ? '' : `${status} ${type}`;
}
