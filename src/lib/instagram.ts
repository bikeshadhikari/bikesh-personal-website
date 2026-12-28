import 'server-only';
import { sql } from './db';
import { getSettings, saveSettings } from './settings';

/*
 * Bikesh's own Instagram reels, through Instagram's official API
 * ("Instagram API with Instagram Login", a Professional account).
 *
 * The first token comes from Vercel (IG_ACCESS_TOKEN). Tokens last 60 days,
 * so once a week the website swaps it for a fresh one and keeps that in its
 * settings; from then on the saved one is used. Nothing here can post or
 * change anything on Instagram: the token only reads.
 */

// Overridable only for local testing.
export const GRAPH = process.env.IG_GRAPH_BASE || 'https://graph.instagram.com';

type TokenState = { token: string; source: 'saved' | 'vercel' } | null;

async function currentToken(): Promise<TokenState> {
  const s = await getSettings();
  if (s.ig_token && s.ig_token.length > 20) return { token: s.ig_token, source: 'saved' };
  const env = (process.env.IG_ACCESS_TOKEN ?? '').trim();
  return env.length > 20 ? { token: env, source: 'vercel' } : null;
}

export function instagramConfigured(): boolean {
  return (process.env.IG_ACCESS_TOKEN ?? '').trim().length > 20;
}

/** Swap the token for a fresh 60-day one about once a week. */
async function refreshIfDue(state: NonNullable<TokenState>): Promise<string> {
  const s = await getSettings();
  const last = Date.parse(s.ig_token_refreshed_at ?? '');
  if (Number.isFinite(last) && Date.now() - last < 6 * 24 * 3600 * 1000) return state.token;
  try {
    const res = await fetch(`${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(state.token)}`,
      { cache: 'no-store' });
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (res.ok && body.access_token) {
      await saveSettings({
        ig_token: body.access_token,
        ig_token_refreshed_at: new Date().toISOString(),
        ig_token_expires_at: new Date(Date.now() + (body.expires_in ?? 5184000) * 1000).toISOString(),
      }, 'agent');
      return body.access_token;
    }
  } catch { /* keep using the current one; tried again next run */ }
  return state.token;
}

type Media = {
  id: string; caption?: string; media_type?: string; media_product_type?: string;
  permalink?: string; timestamp?: string;
};

export type InstagramStatus = { ok: boolean; message: string };

/**
 * Queue reels from the last three weeks that are not queued yet. Returns how
 * many were added, plus a line for the dashboard.
 */
export async function queueInstagram(): Promise<{ added: number; status: InstagramStatus }> {
  const state = await currentToken();
  if (!state) return { added: 0, status: { ok: false, message: 'Not connected: IG_ACCESS_TOKEN is not set in Vercel.' } };
  const token = await refreshIfDue(state);

  const fields = 'id,caption,media_type,media_product_type,permalink,timestamp';
  const res = await fetch(`${GRAPH}/me/media?fields=${fields}&limit=25&access_token=${encodeURIComponent(token)}`,
    { cache: 'no-store' });
  const body = (await res.json().catch(() => ({}))) as { data?: Media[]; error?: { message?: string } };
  if (!res.ok || !Array.isArray(body.data)) {
    const message = `Instagram refused: ${body.error?.message ?? `HTTP ${res.status}`}`.slice(0, 300);
    await saveSettings({ ig_status: message }, 'agent');
    return { added: 0, status: { ok: false, message } };
  }

  const cutoff = Date.now() - 21 * 24 * 3600 * 1000;
  let added = 0;
  for (const m of body.data) {
    const isVideo = m.media_type === 'VIDEO' || m.media_product_type === 'REELS';
    const when = Date.parse(m.timestamp ?? '');
    if (!isVideo || !m.permalink || !(when > cutoff)) continue;
    const caption = (m.caption ?? '').trim();
    const firstLine = caption.split('\n').map((l) => l.trim()).find((l) => l.length > 3) ?? 'Instagram reel';
    const inserted = await sql`
      INSERT INTO agent_jobs (source, target, title, source_text, source_url, created_at)
      VALUES ('instagram', 'both', ${firstLine.slice(0, 300)}, ${caption.slice(0, 40000)}, ${m.permalink.slice(0, 500)},
              ${new Date(when).toISOString()})
      ON CONFLICT DO NOTHING RETURNING id`;
    added += inserted.length;
  }
  const renewed = state.source === 'saved' || token !== state.token;
  const message = `Connected (${renewed ? 'token renewed automatically' : 'token from Vercel'}); last checked ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.`;
  await saveSettings({ ig_status: message }, 'agent');
  return { added, status: { ok: true, message } };
}

/** A working token (renewed when due), or null when Instagram is not connected. */
export async function instagramToken(): Promise<string | null> {
  const state = await currentToken();
  return state ? refreshIfDue(state) : null;
}
