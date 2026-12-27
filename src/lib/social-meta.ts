import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { GRAPH as IG_GRAPH, instagramToken } from './instagram';
import {
  acted, cachedPermalink, handleComment, rememberPermalink, shortError,
  type Adapter, type IncomingComment, type PollResult,
} from './social';

/*
 * Instagram (Instagram API with Instagram Login) and Facebook Pages (Graph
 * API with a Page access token). Both send new comments to one webhook,
 * /api/social/meta/webhook, and are checked again by the regular poll.
 */

// Overridable only for local testing. Unversioned = the app's default version.
const FB_GRAPH = process.env.FB_GRAPH_BASE || 'https://graph.facebook.com';
const WEEK = 6.5 * 24 * 3600 * 1000;

async function post(url: string, token: string, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (res.ok) return 'ok';
  const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  return shortError('failed', err.error?.message ?? `HTTP ${res.status}`);
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return body;
}

/* ---------------- Instagram ---------------- */

/** The short code in a post link: instagram.com/reel/ABC123/ → ABC123. */
export function shortcodeOf(url: string): string {
  return /instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]+)/i.exec(url)?.[1] ?? '';
}

let igOwn: string | null = null;

export const instagram: Adapter = {
  platform: 'instagram',
  async ownId() {
    if (igOwn) return igOwn;
    const token = await instagramToken();
    if (!token) return '';
    const me = await getJson<{ user_id?: string; id?: string }>(
      `${IG_GRAPH}/me?fields=user_id,id&access_token=${encodeURIComponent(token)}`);
    igOwn = String(me.user_id ?? me.id ?? '');
    return igOwn;
  },
  async postKeys(c) {
    const token = await instagramToken();
    if (!token || !c.mediaId) return [];
    const permalink = await cachedPermalink('instagram', c.mediaId, async () =>
      (await getJson<{ permalink?: string }>(
        `${IG_GRAPH}/${c.mediaId}?fields=permalink&access_token=${encodeURIComponent(token)}`)).permalink ?? '');
    return [shortcodeOf(permalink)].filter(Boolean);
  },
  async reply(c, text) {
    const token = await instagramToken();
    if (!token) return 'failed: Instagram not connected';
    return post(`${IG_GRAPH}/${c.commentId}/replies`, token, { message: text });
  },
  async dm(c, text) {
    const token = await instagramToken();
    if (!token) return 'failed: Instagram not connected';
    // A "private reply": one DM per comment, within 7 days of it.
    return post(`${IG_GRAPH}/me/messages`, token, { recipient: { comment_id: c.commentId }, message: { text } });
  },
};

export async function pollInstagram(since: number = Date.now() - WEEK): Promise<PollResult> {
  const token = await instagramToken();
  if (!token) return { checked: 0, handled: 0, note: 'not connected' };
  const media = await getJson<{ data?: { id: string; permalink?: string }[] }>(
    `${IG_GRAPH}/me/media?fields=id,permalink,timestamp&limit=15&access_token=${encodeURIComponent(token)}`);
  const out: PollResult = { checked: 0, handled: 0 };
  for (const m of media.data ?? []) {
    const comments = await getJson<{ data?: { id: string; text?: string; username?: string; timestamp?: string; from?: { id?: string } }[] }>(
      `${IG_GRAPH}/${m.id}/comments?fields=id,text,username,timestamp,from&limit=50&access_token=${encodeURIComponent(token)}`,
    ).catch(() => ({ data: [] }));
    for (const c of comments.data ?? []) {
      if (!(Date.parse(c.timestamp ?? '') > since)) continue;
      out.checked++;
      // Only now, with a comment to handle, is the database used.
      if (m.permalink) await rememberPermalink('instagram', m.id, m.permalink);
      const r = await handleComment(instagram, {
        commentId: c.id, mediaId: m.id, text: c.text ?? '', username: c.username ?? '', fromId: c.from?.id ?? '',
      });
      if (acted(r)) out.handled++;
    }
  }
  return out;
}

/* ---------------- Facebook Page ---------------- */

function fbPage() {
  const id = (process.env.FB_PAGE_ID ?? '').trim();
  const token = (process.env.FB_PAGE_TOKEN ?? '').trim();
  return id && token.length > 20 ? { id, token } : null;
}

export function facebookConfigured(): boolean {
  return fbPage() !== null;
}

/** Ids a Facebook post link can contain: the post id and the parts of its permalink. */
export function facebookKeys(postId: string, permalink: string): string[] {
  const keys = new Set<string>();
  if (postId) {
    keys.add(postId);
    const tail = postId.split('_').pop();
    if (tail) keys.add(tail);
  }
  if (permalink) {
    try {
      const u = new URL(permalink);
      for (const part of u.pathname.split('/')) if (part.length >= 8 && /\d|pfbid/.test(part)) keys.add(part);
      for (const name of ['story_fbid', 'fbid', 'v']) {
        const v = u.searchParams.get(name);
        if (v) keys.add(v);
      }
    } catch { /* not a URL */ }
  }
  return [...keys];
}

export const facebook: Adapter = {
  platform: 'facebook',
  async ownId() {
    return fbPage()?.id ?? '';
  },
  async postKeys(c) {
    const page = fbPage();
    if (!page || !c.mediaId) return [];
    const permalink = await cachedPermalink('facebook', c.mediaId, async () =>
      (await getJson<{ permalink_url?: string }>(
        `${FB_GRAPH}/${c.mediaId}?fields=permalink_url&access_token=${encodeURIComponent(page.token)}`)).permalink_url ?? '');
    return facebookKeys(c.mediaId, permalink);
  },
  async reply(c, text) {
    const page = fbPage();
    if (!page) return 'failed: Facebook Page not connected';
    return post(`${FB_GRAPH}/${c.commentId}/comments`, page.token, { message: text });
  },
  async dm(c, text) {
    const page = fbPage();
    if (!page) return 'failed: Facebook Page not connected';
    // A "private reply" through Messenger: one per comment, within 7 days.
    return post(`${FB_GRAPH}/${page.id}/messages`, page.token, { recipient: { comment_id: c.commentId }, message: { text } });
  },
};

export async function pollFacebook(since: number = Date.now() - WEEK): Promise<PollResult> {
  const page = fbPage();
  if (!page) return { checked: 0, handled: 0, note: 'not connected' };
  const t = encodeURIComponent(page.token);
  const posts = await getJson<{ data?: { id: string; permalink_url?: string }[] }>(
    `${FB_GRAPH}/${page.id}/posts?fields=id,permalink_url&limit=10&access_token=${t}`);
  const out: PollResult = { checked: 0, handled: 0 };
  for (const p of posts.data ?? []) {
    const comments = await getJson<{ data?: { id: string; message?: string; created_time?: string; from?: { id?: string; name?: string } }[] }>(
      `${FB_GRAPH}/${p.id}/comments?fields=id,message,created_time,from&filter=toplevel&order=reverse_chronological&limit=50&access_token=${t}`,
    ).catch(() => ({ data: [] }));
    for (const c of comments.data ?? []) {
      if (!(Date.parse(c.created_time ?? '') > since)) continue;
      out.checked++;
      if (p.permalink_url) await rememberPermalink('facebook', p.id, p.permalink_url);
      const r = await handleComment(facebook, {
        commentId: c.id, mediaId: p.id, text: c.message ?? '', username: c.from?.name ?? '', fromId: c.from?.id ?? '',
      });
      if (acted(r)) out.handled++;
    }
  }
  return out;
}

/* ---------------- Webhook (both) ---------------- */

/** Meta signs each delivery with the app secret; either app's secret is accepted. */
export function validMetaSignature(raw: string, header: string): boolean {
  const secrets = [process.env.IG_APP_SECRET, process.env.FB_APP_SECRET].map((s) => (s ?? '').trim()).filter(Boolean);
  const given = Buffer.from(header);
  return secrets.some((secret) => {
    const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

export function metaSecretsSet(): boolean {
  return Boolean((process.env.IG_APP_SECRET ?? '').trim() || (process.env.FB_APP_SECRET ?? '').trim());
}

export function metaVerifyTokens(): string[] {
  return [process.env.IG_WEBHOOK_VERIFY_TOKEN, process.env.FB_WEBHOOK_VERIFY_TOKEN]
    .map((s) => (s ?? '').trim()).filter(Boolean);
}

type Change = { field?: string; value?: Record<string, unknown> };
type Delivery = { object?: string; entry?: { id?: string; changes?: Change[] }[] };

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Turn a webhook delivery into handled comments. */
export async function processMetaDelivery(body: Delivery): Promise<string[]> {
  const results: string[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value ?? {};
      try {
        if (change.field === 'comments' && v.id) {
          const from = (v.from ?? {}) as { id?: string; username?: string };
          const media = (v.media ?? {}) as { id?: string };
          results.push(await handleComment(instagram, {
            commentId: str(v.id), mediaId: str(media.id), text: str(v.text),
            username: str(from.username), fromId: str(from.id), parentId: str(v.parent_id) || undefined,
          }));
        } else if (change.field === 'feed' && v.item === 'comment' && v.verb === 'add' && v.comment_id) {
          const from = (v.from ?? {}) as { id?: string; name?: string };
          const postId = str(v.post_id);
          const parent = str(v.parent_id);
          results.push(await handleComment(facebook, {
            commentId: str(v.comment_id), mediaId: postId, text: str(v.message),
            username: str(from.name), fromId: str(from.id),
            // Top-level comments name the post as their parent.
            parentId: parent && parent !== postId ? parent : undefined,
          }));
        }
      } catch { /* the regular poll picks it up again */ }
    }
  }
  return results;
}
