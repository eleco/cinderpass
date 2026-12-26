import { pageMetadata } from '@/lib/metadata';
import { PageShell } from '@/components/PageShell';
import { POSTS, postDate } from '@/lib/blog';

export const metadata = pageMetadata({
  title: 'Blog',
  description: 'Notes from Cinderpass on sharing passwords and private details safely, and on how the tool works.',
  path: '/blog',
});

export default function BlogIndex() {
  return (
    <PageShell width="reading">
      <section className="hero">
        <h1>Blog</h1>
        <p className="lede">Notes on sharing passwords and private details safely, and on how Cinderpass works.</p>
      </section>
      <ul className="post-list">
        {POSTS.map((post) => (
          <li key={post.slug}>
            <a href={`/blog/${post.slug}`}>{post.title}</a>
            <span className="post-meta">{postDate(post.date)}</span>
            <p>{post.description}</p>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
