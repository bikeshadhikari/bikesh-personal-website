import { notFound, redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { cached } from '@/lib/cache';
import { scheduleEpoch } from '@/lib/schedule';

/**
 * Every live short link in one cached map, so a mistyped address or a bot
 * probing random paths is answered without waking the database.
 */
const shortLinks = cached('short-links', async (_epoch: number): Promise<Record<string, string>> => {
  const rows = await sql<{ short_link: string; slug: string }[]>`
    SELECT short_link, slug FROM tech_links
    WHERE short_link <> '' AND status = 'published' AND (published_at IS NULL OR published_at <= NOW())`;
  return Object.fromEntries(rows.map((r) => [r.short_link.toLowerCase(), r.slug]));
});

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ short: string }>;
  searchParams: Promise<{ lang?: string }>;
};

/**
 * Short links for Simplified Tech posts: bikeshadhikari.com.np/wifi opens the
 * post whose short link is "wifi". Every real page is a folder of its own and
 * is matched before this, so a short link can never hide one; anything that
 * is not a short link gets the ordinary not-found page.
 */
export default async function ShortLink({ params, searchParams }: Props) {
  const [{ short }, { lang }] = await Promise.all([params, searchParams]);
  const key = decodeURIComponent(short).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(key)) notFound();

  let slug: string | null = null;
  try {
    slug = (await shortLinks(await scheduleEpoch()))[key] ?? null;
  } catch {
    slug = null;
  }
  if (!slug) notFound();
  redirect(`/tech/${slug}${lang === 'ne' || lang === 'en' ? `?lang=${lang}` : ''}`);
}
