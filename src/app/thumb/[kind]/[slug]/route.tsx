import { sql } from '@/lib/db';
import { getTechSettings, st, techAccent } from '@/lib/tech';
import { pickIcon, renderThumb } from '@/lib/thumb';
import { csvList } from '@/lib/utils';

export const runtime = 'nodejs';

/**
 * /thumb/blog/<slug> and /thumb/tech/<slug>: the branded thumbnail of a post,
 * 1200×630 by default, square with ?f=square. Used as the cover on the page,
 * on cards, and as the picture in link previews.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  const format = new URL(request.url).searchParams.get('f') === 'square' ? 'square' : 'wide';
  const s = await getTechSettings();

  let title = '';
  let label = '';
  let chips: string[] = [];
  try {
    if (kind === 'blog') {
      const rows = await sql<{ title: string; tags: string; category: string | null; kicker: string | null }[]>`
        SELECT p.title, p.tags, c.name AS category, t.kicker
        FROM posts p LEFT JOIN categories c ON c.id = p.category_id
        LEFT JOIN tech_links t ON t.id = p.source_tech_id
        WHERE p.slug = ${slug} AND p.status = 'published' LIMIT 1`;
      const r = rows[0];
      if (r) {
        title = r.title;
        label = r.kicker || 'Tech Explainer';
        chips = csvList(r.tags).slice(0, 3);
      }
    } else if (kind === 'tech') {
      const rows = await sql<{ title: string; kicker: string; collection: string | null }[]>`
        SELECT l.title, l.kicker, c.name AS collection FROM tech_links l
        LEFT JOIN tech_collections c ON c.id = l.collection_id
        WHERE l.slug = ${slug} AND l.status = 'published' LIMIT 1`;
      const r = rows[0];
      if (r) {
        title = r.title;
        label = r.kicker || r.collection || '';
        chips = r.collection && r.kicker ? [r.collection] : [];
      }
    }
  } catch {
    // Fall through to the plain brand card.
  }

  if (!title) {
    title = st(s, 'st_tagline');
    label = st(s, 'st_kicker');
  }

  return renderThumb({
    title, label, chips,
    icon: pickIcon(`${title} ${label} ${chips.join(' ')}`),
    accent: techAccent(s),
    handle: st(s, 'st_handle'),
    format,
  });
}
