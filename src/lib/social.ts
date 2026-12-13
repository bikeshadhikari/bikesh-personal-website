import 'server-only';
import { sql } from './db';
import { ensureSchema } from './schema';

/*
 * Keyword comment automation for Instagram, Facebook Pages, YouTube and
 * TikTok, through each platform's official API (no passwords, no bots).
 *
 * A rule says: on this post (or on every post), when a comment contains one of
 * these keywords, reply publicly with this text and/or send the commenter this
 * DM. Each platform file (social-meta, social-youtube, social-tiktok) turns its
 * comments into an IncomingComment and says how to reply; this file decides
 * what to do and makes sure every comment is handled exactly once.
 */

export type Platform = 'instagram' | 'facebook' | 'youtube' | 'tiktok';

export const PLATFORM_NAMES: Record<Platform, string> = {
  instagram: 'Instagram', facebook: 'Facebook Page', youtube: 'YouTube', tiktok: 'TikTok',
};

export type SocialRule = {
  id: number; platform: string; name: string; post_url: string; keywords: string;
  public_reply: string; dm_text: string; enabled: boolean; sort_order: number;
};

export type IncomingComment = {
  commentId: string;
  /** The post, reel or video the comment is on. */
  mediaId: string;
  text: string;
  username: string;
  fromId: string;
  /** Set when the comment is a reply inside a thread; those are left alone. */
  parentId?: string;
};

/** How one platform answers a comment. */
export type Adapter = {
  platform: Platform;
  /** The account's own id, so its own comments are never answered. */
  ownId(): Promise<string>;
  /** Strings that identify the post (ids, short codes); a rule's post link must contain one. */
  postKeys(c: IncomingComment): Promise<string[]>;
  /** Public reply under the comment. Returns "ok" or "failed: …". */
  reply(c: IncomingComment, text: string): Promise<string>;
  /** Private message to the commenter; absent where the platform has none. */
  dm?(c: IncomingComment, text: string): Promise<string>;
};

function keywordsOf(rule: SocialRule): string[] {
  return rule.keywords.split(/[,\n]/).map((k) => k.trim().toLowerCase()).filter(Boolean);
}

/** True when the comment contains the keyword as a word (any capitalisation; Nepali works too). */
export function hasKeyword(comment: string, keyword: string): boolean {
  const text = ` ${comment.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@#]+/gu, ' ')} `;
  const word = keyword.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@#]+/gu, ' ').trim();
  return word !== '' && text.includes(` ${word} `);
}

/** Does the rule's post link point at the post these keys describe? */
export function sameFeedPost(ruleUrl: string, keys: string[]): boolean {
  const url = ruleUrl.trim();
  if (!url) return true;
  return keys.some((k) => k.length >= 4 && url.includes(k));
}

const fill = (t: string, username: string) =>
  t.replace(/\{username\}/g, username ? (/^[\w.]+$/.test(username) ? `@${username}` : username) : '').trim();

export function shortError(prefix: string, message: string) {
  return `${prefix}: ${message}`.slice(0, 300);
}

/** Handle one comment: find the first matching rule, then reply and/or DM. */
export async function handleComment(adapter: Adapter, c: IncomingComment): Promise<string> {
  await ensureSchema();
  if (!c.commentId || !c.text.trim()) return 'ignored: empty';
  if (c.parentId) return 'ignored: a reply in a thread';
  const own = await adapter.ownId().catch(() => '');
  if (own && c.fromId === own) return 'ignored: own comment';

  // Claim the comment first, so two deliveries never act twice.
  const claimed = await sql`INSERT INTO social_events (platform, comment_id, media_id, username, comment, result)
    VALUES (${adapter.platform}, ${c.commentId.slice(0, 120)}, ${c.mediaId.slice(0, 120)}, ${c.username.slice(0, 160)},
            ${c.text.slice(0, 2000)}, 'pending')
    ON CONFLICT (platform, comment_id) DO NOTHING RETURNING id`;
  if (claimed.length === 0) return 'ignored: already handled';

  const rules = await sql<SocialRule[]>`SELECT * FROM social_rules
    WHERE enabled AND platform = ${adapter.platform} ORDER BY (post_url = '') ASC, sort_order ASC, id ASC`;
  let keys: string[] | null = null;
  let match: SocialRule | null = null;
  for (const rule of rules) {
    if (!keywordsOf(rule).some((k) => hasKeyword(c.text, k))) continue;
    if (rule.post_url.trim()) {
      keys ??= await adapter.postKeys(c).catch(() => []);
      if (!sameFeedPost(rule.post_url, keys)) continue;
    }
    match = rule;
    break;
  }
  if (!match) {
    await sql`UPDATE social_events SET result = 'no matching keyword'
      WHERE platform = ${adapter.platform} AND comment_id = ${c.commentId}`;
    return 'no match';
  }

  const done: string[] = [];
  if (match.dm_text.trim()) {
    done.push(adapter.dm
      ? `DM ${await adapter.dm(c, fill(match.dm_text, c.username)).catch((e) => shortError('failed', String(e)))}`
      : `DM skipped (${PLATFORM_NAMES[adapter.platform]} has no DMs for comments)`);
  }
  if (match.public_reply.trim()) {
    done.push(`reply ${await adapter.reply(c, fill(match.public_reply, c.username)).catch((e) => shortError('failed', String(e)))}`);
  }
  const result = done.join('; ') || 'matched, nothing to send';
  await sql`UPDATE social_events SET rule_id = ${match.id}, result = ${result}
    WHERE platform = ${adapter.platform} AND comment_id = ${c.commentId}`;
  return result;
}

export type PollResult = { checked: number; handled: number; note?: string };

/** Counts a handleComment result for the poll summaries. */
export function acted(result: string): boolean {
  return !result.startsWith('ignored') && result !== 'no match';
}

/** Cached post link for a post id (saves an API call per comment). */
export async function cachedPermalink(platform: Platform, mediaId: string, lookup: () => Promise<string>): Promise<string> {
  const cached = await sql<{ permalink: string }[]>`
    SELECT permalink FROM social_media WHERE platform = ${platform} AND media_id = ${mediaId}`;
  if (cached[0]?.permalink) return cached[0].permalink;
  const permalink = await lookup().catch(() => '');
  if (permalink) await rememberPermalink(platform, mediaId, permalink);
  return permalink;
}

export async function rememberPermalink(platform: Platform, mediaId: string, permalink: string) {
  await sql`INSERT INTO social_media (platform, media_id, permalink) VALUES (${platform}, ${mediaId}, ${permalink.slice(0, 500)})
    ON CONFLICT (platform, media_id) DO UPDATE SET permalink = EXCLUDED.permalink`;
}
