import { COMMIT_SHA, COMMIT_URL, REPO_URL } from '@/lib/source';

// One line, the same on every page. It links to the source and, when known, the exact
// deployed commit, so visitors can verify the JavaScript they are running.
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a href="/architecture">Architecture</a>
      <a href="/faq">FAQ</a>
      <a href="/secret-sharing-tools">Compare tools</a>
      <a href="/password-generator">Password generator</a>
      <a href="/blog">Blog</a>
      <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
      {COMMIT_URL ? (
        <a href={COMMIT_URL} target="_blank" rel="noopener noreferrer" title={COMMIT_SHA!}>
          build {COMMIT_SHA!.slice(0, 7)} ↗
        </a>
      ) : null}
    </footer>
  );
}
