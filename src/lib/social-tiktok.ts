import 'server-only';
import { getSettings, saveSettings } from './settings';
import { acted, handleComment, shortError, type Adapter, type PollResult } from './social';

/*
 * TikTok comment replies through TikTok's official API for Business
 * (Business account + an approved developer app with comment access).
 * TikTok offers no API for DMs, so rules here only reply publicly.
 *
 * Tokens: TIKTOK_APP_ID / TIKTOK_APP_SECRET / TIKTOK_REFRESH_TOKEN /
 * TIKTOK_BUSINESS_ID in Vercel. Access tokens last a day, so the website swaps
 * them itself and keeps the newest pair in its settings.
 */

// Overridable only for local testing.
const API = process.env.TIKTOK_API_BASE || 'https://business-api.tiktok.com/open_api/v1.3';

type Envelope<T> = { code?: number; message?: string; data?: T };

function app() {
  const id = (process.env.TIKTOK_APP_ID ?? '').trim();
  const secret = (process.env.TIKTOK_APP_SECRET ?? '').trim();
  const business = (process.env.TIKTOK_BUSINESS_ID ?? '').trim();
  return id && secret && business ? { id, secret, business } : null;
}

export function tiktokConfigured(): boolean {
  return app() !== null && Boolean((process.env.TIKTOK_REFRESH_TOKEN ?? '').trim() || (process.env.TIKTOK_ACCESS_TOKEN ?? '').trim());
}

async function accessToken(): Promise<string | null> {
  const a = app();
  if (!a) return null;
  const s = await getSettings();
  if (s.tt_access_token && Date.parse(s.tt_expires_at ?? '') > Date.now() + 10 * 60 * 1000) return s.tt_access_token;

  const refresh = s.tt_refresh_token || (process.env.TIKTOK_REFRESH_TOKEN ?? '').trim();
  if (!refresh) return (process.env.TIKTOK_ACCESS_TOKEN ?? '').trim() || null;
  const res = await fetch(`${API}/tt_user/oauth2/refresh_token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: a.id, client_secret: a.secret, grant_type: 'refresh_token', refresh_token: refresh }),
  });
  const body = (await res.json().catch(() => ({}))) as Envelope<{ access_token?: string; refresh_token?: string; expires_in?: number }>;
  const d = body.data;
  if (!res.ok || body.code !== 0 || !d?.access_token) {
    await saveSettings({ tt_status: shortError('TikTok refused the token', body.message ?? `HTTP ${res.status}`) }, 'social');
    return (process.env.TIKTOK_ACCESS_TOKEN ?? '').trim() || null;
  }
  await saveSettings({
    tt_access_token: d.access_token,
    tt_refresh_token: d.refresh_token || refresh,
    tt_expires_at: new Date(Date.now() + (d.expires_in ?? 86400) * 1000).toISOString(),
  }, 'social');
  return d.access_token;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await accessToken();
  if (!token) throw new Error('TikTok not connected');
  const res = await fetch(`${API}/${path}`, {
    ...init, cache: 'no-store',
    headers: { 'Access-Token': token, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as Envelope<T>;
  if (!res.ok || body.code !== 0) throw new Error(body.message ?? `HTTP ${res.status}`);
  return (body.data ?? {}) as T;
}

/** The video id in a TikTok link: tiktok.com/@bikesh.adh/video/7412345678901234567. */
export function tiktokVideoId(url: string): string {
  return /\/(?:video|photo)\/(\d{8,})/.exec(url)?.[1] ?? '';
}

export const tiktok: Adapter = {
  platform: 'tiktok',
  async ownId() {
    return app()?.business ?? '';
  },
  async postKeys(c) {
    return c.mediaId ? [c.mediaId] : [];
  },
  async reply(c, text) {
    const a = app();
    if (!a) return 'failed: TikTok not connected';
    try {
      await call('business/comment/reply/create/', {
        method: 'POST',
        body: JSON.stringify({ business_id: a.business, video_id: c.mediaId, comment_id: c.commentId, text }),
      });
      return 'ok';
    } catch (e) {
      return shortError('failed', e instanceof Error ? e.message : String(e));
    }
  },
  // No dm: TikTok has no API for direct messages.
};

type TikTokComment = {
  comment_id?: string; text?: string; create_time?: number | string;
  user_id?: string; username?: string; display_name?: string; parent_comment_id?: string; owner?: boolean;
};

export async function pollTikTok(sinceMs: number = Date.now() - 6.5 * 24 * 3600 * 1000): Promise<PollResult> {
  const a = app();
  if (!a || !tiktokConfigured()) return { checked: 0, handled: 0, note: 'not connected' };
  const fields = encodeURIComponent(JSON.stringify(['item_id', 'create_time', 'share_url']));
  const list = await call<{ videos?: { item_id?: string; create_time?: number | string }[] }>(
    `business/video/list/?business_id=${encodeURIComponent(a.business)}&fields=${fields}&max_count=10`);
  const since = sinceMs / 1000;
  const out: PollResult = { checked: 0, handled: 0 };
  for (const v of list.videos ?? []) {
    if (!v.item_id) continue;
    const comments = await call<{ comments?: TikTokComment[] }>(
      `business/comment/list/?business_id=${encodeURIComponent(a.business)}&video_id=${v.item_id}&sort_field=create_time&sort_order=desc&max_count=50`,
    ).catch(() => ({ comments: [] as TikTokComment[] }));
    for (const c of comments.comments ?? []) {
      if (!c.comment_id || !(Number(c.create_time) > since) || c.owner) continue;
      out.checked++;
      const parent = c.parent_comment_id && c.parent_comment_id !== c.comment_id && c.parent_comment_id !== '0' ? c.parent_comment_id : undefined;
      const r = await handleComment(tiktok, {
        commentId: c.comment_id, mediaId: v.item_id, text: c.text ?? '',
        username: c.username ?? c.display_name ?? '', fromId: c.user_id ?? '', parentId: parent,
      });
      if (acted(r)) out.handled++;
    }
  }
  // Saved only when it changes: every settings save clears the site's page cache.
  if ((await getSettings()).tt_status !== 'Connected.') await saveSettings({ tt_status: 'Connected.' }, 'social');
  return out;
}
