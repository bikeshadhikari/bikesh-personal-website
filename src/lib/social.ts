import 'server-only';
import { sql } from './db';
import { ensureSchema } from './schema';
import { GRAPH, instagramToken } from './instagram';

/*
 * Comment automation for Instagram, through Meta's official API.
 *
 * A rule says: on this post (or on every post), when a comment contains one of
 * these keywords, reply publicly with this text and send the commenter this
 * DM (a "private reply", which Instagram allows once per comment within
 * seven days). Comments arrive instantly through the webhook; a daily check
 * catches any the webhook missed. Each comment is handled once.
 */

export type SocialRule = {
  id: number; platform: string; name: string; post_url: string; keywords: string;
  public_reply: string; dm_text: string; enabled: boolean; sort_order: number;
};

/** The short code in a post link: instagram.com/reel/ABC123/ → ABC123. */
export function shortcodeOf(url: string): string {
  return /instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/i.exec(url)?.[1] ?? '';
}

function keywordsOf(rule: SocialRule): string[] {
  return rule.keywords.split(/[,\n]/).map((k) => k.trim().toLowerCase()).filter(Boolean);
}

/** True when the comment contains the keyword as a word (any capitalisation; Nepali works too). */
export function hasKeyword(comment: string, keyword: string): boolean {
  const text = ` ${comment.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@#]+/gu, ' ')} `;
  const word = keyword.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@#]+/gu, ' ').trim();
  return word !== '' && text.includes(` ${word} `);
}

const fill = (t: string, username: string) => t.replace(/\{username\}/g, username ? `@${username}` : '').trim();

async function permalinkOf(mediaId: string, token: string): Promise<string> {
  const cached = await sql<{ permalink: string }[]>`
    SELECT permalink FROM social_media WHERE platform = 'instagram' AND media_id = ${mediaId}`;
  if (cached[0]?.permalink) return cached[0].permalink;
  const res = await fetch(`${GRAPH}/${mediaId}?fields=permalink&access_token=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const body = (await res.json().catch(() => ({}))) as { permalink?: string };
  const permalink = body.permalink ?? '';
  if (permalink) {
    await sql`INSERT INTO social_media (platform, media_id, permalink) VALUES ('instagram', ${mediaId}, ${permalink})
      ON CONFLICT (platform, media_id) DO UPDATE SET permalink = EXCLUDED.permalink`;
  }
  return permalink;
}

async function graphPost(path: string, token: string, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${GRAPH}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (res.ok) return 'ok';
  const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  return `failed: ${err.error?.message ?? `HTTP ${res.status}`}`.slice(0, 300);
}

export type IncomingComment = {
  commentId: string; mediaId: string; text: string; username: string; fromId: string; parentId?: string;
};

let ownIdCache: string | null = null;
async function ownAccountId(token: string): Promise<string> {
  if (ownIdCache) return ownIdCache;
  const res = await fetch(`${GRAPH}/me?fields=user_id,id,username&access_token=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const body = (await res.json().catch(() => ({}))) as { user_id?: string; id?: string };
  ownIdCache = String(body.user_id ?? body.id ?? '');
  return ownIdCache;
}

/** Handle one comment: find the first matching rule, reply publicly, send the DM. */
export async function handleInstagramComment(c: IncomingComment): Promise<string> {
  await ensureSchema();
  if (!c.commentId || !c.text) return 'ignored: empty';
  if (c.parentId) return 'ignored: a reply in a thread';
  const token = await instagramToken();
  if (!token) return 'ignored: Instagram not connected';
  const own = await ownAccountId(token);
  if (own && (c.fromId === own)) return 'ignored: own comment';

  // Claim the comment first, so two deliveries never act twice.
  const claimed = await sql`INSERT INTO social_events (platform, comment_id, media_id, username, comment, result)
    VALUES ('instagram', ${c.commentId}, ${c.mediaId}, ${c.username.slice(0, 160)}, ${c.text.slice(0, 2000)}, 'pending')
    ON CONFLICT (comment_id) DO NOTHING RETURNING id`;
  if (claimed.length === 0) return 'ignored: already handled';

  const rules = await sql<SocialRule[]>`SELECT * FROM social_rules
    WHERE enabled AND platform = 'instagram' ORDER BY (post_url = '') ASC, sort_order ASC, id ASC`;
  let permalink = '';
  let match: SocialRule | null = null;
  for (const rule of rules) {
    if (!keywordsOf(rule).some((k) => hasKeyword(c.text, k))) continue;
    if (rule.post_url.trim()) {
      permalink ||= await permalinkOf(c.mediaId, token);
      if (!permalink || shortcodeOf(permalink) !== shortcodeOf(rule.post_url)) continue;
    }
    match = rule;
    break;
  }
  if (!match) {
    await sql`UPDATE social_events SET result = 'no matching keyword' WHERE comment_id = ${c.commentId}`;
    return 'no match';
  }

  const done: string[] = [];
  if (match.dm_text.trim()) {
    done.push(`DM ${await graphPost('me/messages', token, {
      recipient: { comment_id: c.commentId }, message: { text: fill(match.dm_text, c.username) },
    })}`);
  }
  if (match.public_reply.trim()) {
    done.push(`reply ${await graphPost(`${c.commentId}/replies`, token, { message: fill(match.public_reply, c.username) })}`);
  }
  const result = done.join('; ') || 'matched, nothing to send';
  await sql`UPDATE social_events SET rule_id = ${match.id}, result = ${result} WHERE comment_id = ${c.commentId}`;
  return result;
}

/**
 * Safety net: read recent comments on recent posts and handle any the webhook
 * missed (still within Instagram's seven-day window).
 */
export async function pollInstagram(): Promise<{ checked: number; handled: number }> {
  await ensureSchema();
  const token = await instagramToken();
  if (!token) return { checked: 0, handled: 0 };
  const media = await fetch(`${GRAPH}/me/media?fields=id,permalink,timestamp&limit=15&access_token=${encodeURIComponent(token)}`, { cache: 'no-store' })
    .then((r) => r.json()).catch(() => ({})) as { data?: { id: string; permalink?: string; timestamp?: string }[] };
  const weekAgo = Date.now() - 6.5 * 24 * 3600 * 1000;
  let checked = 0;
  let handled = 0;
  for (const m of media.data ?? []) {
    if (m.permalink) {
      await sql`INSERT INTO social_media (platform, media_id, permalink) VALUES ('instagram', ${m.id}, ${m.permalink})
        ON CONFLICT (platform, media_id) DO NOTHING`;
    }
    const comments = await fetch(`${GRAPH}/${m.id}/comments?fields=id,text,username,timestamp,from&limit=50&access_token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then((r) => r.json()).catch(() => ({})) as { data?: { id: string; text?: string; username?: string; timestamp?: string; from?: { id?: string } }[] };
    for (const c of comments.data ?? []) {
      if (!(Date.parse(c.timestamp ?? '') > weekAgo)) continue;
      checked++;
      const r = await handleInstagramComment({
        commentId: c.id, mediaId: m.id, text: c.text ?? '', username: c.username ?? '', fromId: c.from?.id ?? '',
      });
      if (!r.startsWith('ignored') && r !== 'no match') handled++;
    }
  }
  return { checked, handled };
}
