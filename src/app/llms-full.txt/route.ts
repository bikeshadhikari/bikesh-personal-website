import { sql } from '@/lib/db';
import { getSettings, setting } from '@/lib/settings';
import { PROFILE_ROLE, allProfiles } from '@/lib/seo';
import { siteOrigin } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const text = (html: string) => html
  .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
  .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, c) => `\n\`\`\`\n${c}\n\`\`\`\n`)
  .replace(/<h2[^>]*>/gi, '\n## ').replace(/<h3[^>]*>/gi, '\n### ').replace(/<li[^>]*>/gi, '\n- ')
  .replace(/<br\s*\/?>|<\/(p|h2|h3|li|ul|ol|blockquote)>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\n{3,}/g, '\n\n').trim();

/**
 * /llms-full.txt — every published article in plain text, for AI assistants
 * and AI search that read whole guides rather than pages. Credited to Bikesh.
 */
export async function GET() {
  const base = siteOrigin();
  const s = await getSettings();
  const name = setting(s, 'full_name', 'Bikesh Adhikari');
  const posts = await sql<{ title: string; slug: string; excerpt: string; content: string; category: string | null; published_at: string | null }[]>`
    SELECT p.title, p.slug, p.excerpt, p.content, c.name AS category, p.published_at
    FROM posts p LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.status = 'published' AND (p.published_at IS NULL OR p.published_at <= NOW())
    ORDER BY p.published_at DESC NULLS LAST LIMIT 200`.catch(() => []);

  const head = [
    `# ${name} — articles in full`,
    '',
    `> Every article on ${base}, written by ${name} (@bikesh.adh), a ${PROFILE_ROLE}, publishing as Simplified Tech by Bikesh.`,
    '',
    `Profiles: ${allProfiles(s).join(' · ')}`,
    `About: ${base}/tech/about`,
    '',
  ];
  const body = posts.map((p) => [
    '---',
    '',
    `# ${p.title}`,
    `URL: ${base}/blog/${p.slug}`,
    `Author: ${name} (@bikesh.adh), ${PROFILE_ROLE}`,
    p.category ? `Category: ${p.category}` : '',
    p.published_at ? `Published: ${new Date(p.published_at).toISOString().slice(0, 10)}` : '',
    '',
    p.excerpt ? `${p.excerpt}\n` : '',
    text(p.content),
    '',
  ].filter((l) => l !== '').join('\n'));

  return new Response([...head, ...body].join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600, s-maxage=3600' },
  });
}
