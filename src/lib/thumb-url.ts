/*
 * Where a post's thumbnail lives. Shared by server and client components.
 *
 * Articles written for Simplified Tech (linked to a tech post, or filed in a
 * "Simplified Tech…" category) get a branded thumbnail drawn by /thumb/… when
 * no cover picture was uploaded. Everything else keeps its uploaded cover or
 * the site's ordinary card. The ?v= part changes when the post changes, so a
 * renamed post never shows yesterday's picture.
 */

type BlogLike = {
  slug: string; cover_image?: string | null; source_tech_id?: number | null;
  category_slug?: string | null; updated_at?: string | Date | null; brand_thumb?: boolean | null;
};
type TechLike = { slug: string; cover_image?: string | null; updated_at?: string | Date | null };

function version(value: string | Date | null | undefined): string {
  if (!value) return '1';
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? Math.floor(t / 1000).toString(36) : '1';
}

export function isSimplifiedTechPost(post: BlogLike): boolean {
  return Boolean(post.brand_thumb) || Boolean(post.source_tech_id) || (post.category_slug ?? '').startsWith('simplified-tech');
}

/** The picture for a blog article: its upload, else the branded thumbnail, else none. */
export function blogThumb(post: BlogLike, format: 'wide' | 'square' = 'wide'): string | null {
  if (post.cover_image) return post.cover_image;
  if (!isSimplifiedTechPost(post)) return null;
  return `/thumb/blog/${post.slug}?v=${version(post.updated_at)}${format === 'square' ? '&f=square' : ''}`;
}

/** The picture for a Simplified Tech post: its upload, else the branded thumbnail. */
export function techThumb(link: TechLike, format: 'wide' | 'square' = 'square'): string {
  if (link.cover_image) return link.cover_image;
  return `/thumb/tech/${link.slug}?v=${version(link.updated_at)}${format === 'square' ? '&f=square' : ''}`;
}
