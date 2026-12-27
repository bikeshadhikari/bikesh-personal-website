import 'server-only';
import { getSettings, saveSettings } from './settings';
import { acted, handleComment, shortError, type Adapter, type PollResult } from './social';

/*
 * YouTube comment replies through the official YouTube Data API (free daily
 * quota). Bikesh connects the channel once from the dashboard ("Connect
 * YouTube", Google sign-in); the website keeps the refresh token in its
 * settings. YouTube has no private messages, so rules here only reply publicly.
 *
 * Quota: 10,000 units a day. Reading comments costs 1 per check, each reply 50,
 * so about 150 automatic replies a day fit comfortably.
 */

// Overridable only for local testing.
const API = process.env.YT_API_BASE || 'https://www.googleapis.com/youtube/v3';
const TOKEN_URL = process.env.YT_TOKEN_URL || 'https://oauth2.googleapis.com/token';
export const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.force-ssl';

function client() {
  const id = (process.env.YT_CLIENT_ID ?? '').trim();
  const secret = (process.env.YT_CLIENT_SECRET ?? '').trim();
  return id && secret ? { id, secret } : null;
}

export function youtubeClientSet(): boolean {
  return client() !== null;
}

export async function youtubeConnected(): Promise<boolean> {
  const s = await getSettings();
  return client() !== null && Boolean(s.yt_refresh_token);
}

/** Google's sign-in page, asking only for permission to manage comments. */
export function youtubeAuthUrl(redirectUri: string, state: string): string | null {
  const c = client();
  if (!c) return null;
  const q = new URLSearchParams({
    client_id: c.id, redirect_uri: redirectUri, response_type: 'code', scope: YT_SCOPE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Finish the sign-in: swap the code for a refresh token and keep it. */
export async function youtubeFinishConnect(code: string, redirectUri: string): Promise<string | null> {
  const c = client();
  if (!c) return 'YT_CLIENT_ID / YT_CLIENT_SECRET are not set in Vercel.';
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: c.id, client_secret: c.secret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
  });
  const body = (await res.json().catch(() => ({}))) as { refresh_token?: string; access_token?: string; error_description?: string; error?: string };
  if (!res.ok || !body.refresh_token) return body.error_description ?? body.error ?? `Google answered HTTP ${res.status}`;
  cachedAccess = body.access_token ? { token: body.access_token, until: Date.now() + 50 * 60 * 1000 } : null;
  channelCache = null;
  await saveSettings({ yt_refresh_token: body.refresh_token, yt_connected_at: new Date().toISOString() }, 'social');
  return null;
}

let cachedAccess: { token: string; until: number } | null = null;

async function accessToken(): Promise<string | null> {
  if (cachedAccess && cachedAccess.until > Date.now()) return cachedAccess.token;
  const c = client();
  const s = await getSettings();
  if (!c || !s.yt_refresh_token) return null;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: s.yt_refresh_token, grant_type: 'refresh_token' }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) {
    await saveSettings({ yt_status: `Google refused the saved sign-in (${body.error ?? res.status}); click Connect YouTube again.` }, 'social');
    return null;
  }
  cachedAccess = { token: body.access_token, until: Date.now() + Math.max(60, (body.expires_in ?? 3600) - 300) * 1000 };
  return body.access_token;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await accessToken();
  if (!token) throw new Error('YouTube not connected');
  const res = await fetch(`${API}/${path}`, {
    ...init, cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
  return body;
}

let channelCache: string | null = null;
async function channelId(): Promise<string> {
  if (channelCache) return channelCache;
  const me = await api<{ items?: { id: string }[] }>('channels?part=id&mine=true');
  channelCache = me.items?.[0]?.id ?? '';
  return channelCache;
}

/** The video id in any YouTube link (watch, youtu.be, shorts, live). */
export function youtubeVideoId(url: string): string {
  return /(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/.exec(url)?.[1] ?? '';
}

export const youtube: Adapter = {
  platform: 'youtube',
  ownId: channelId,
  async postKeys(c) {
    return c.mediaId ? [c.mediaId] : [];
  },
  async reply(c, text) {
    try {
      await api('comments?part=snippet', {
        method: 'POST',
        body: JSON.stringify({ snippet: { parentId: c.commentId, textOriginal: text } }),
      });
      return 'ok';
    } catch (e) {
      return shortError('failed', e instanceof Error ? e.message : String(e));
    }
  },
  // No dm: YouTube has no private messages.
};

type Thread = {
  id: string;
  snippet?: {
    videoId?: string;
    topLevelComment?: { id?: string; snippet?: {
      textOriginal?: string; textDisplay?: string; authorDisplayName?: string;
      authorChannelId?: { value?: string }; publishedAt?: string;
    } };
  };
};

export async function pollYouTube(since: number = Date.now() - 3 * 24 * 3600 * 1000): Promise<PollResult> {
  if (!(await youtubeConnected())) return { checked: 0, handled: 0, note: 'not connected' };
  const channel = await channelId();
  if (!channel) return { checked: 0, handled: 0, note: 'no channel on this Google account' };
  const threads = await api<{ items?: Thread[] }>(
    `commentThreads?part=snippet&allThreadsRelatedToChannelId=${channel}&order=time&maxResults=50&textFormat=plainText`);
  const out: PollResult = { checked: 0, handled: 0 };
  for (const t of threads.items ?? []) {
    const top = t.snippet?.topLevelComment;
    const s = top?.snippet;
    if (!s || !(Date.parse(s.publishedAt ?? '') > since)) continue;
    out.checked++;
    const r = await handleComment(youtube, {
      commentId: top?.id ?? t.id, mediaId: t.snippet?.videoId ?? '', text: s.textOriginal ?? s.textDisplay ?? '',
      username: s.authorDisplayName ?? '', fromId: s.authorChannelId?.value ?? '',
    });
    if (acted(r)) out.handled++;
  }
  // Saved only when it changes: every settings save clears the site's page cache.
  if ((await getSettings()).yt_status !== 'Connected.') await saveSettings({ yt_status: 'Connected.' }, 'social');
  return out;
}
