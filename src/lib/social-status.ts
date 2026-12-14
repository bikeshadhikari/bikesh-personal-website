import 'server-only';
import { getSettings } from './settings';
import { instagramConfigured } from './instagram';
import { facebookConfigured, metaSecretsSet, metaVerifyTokens } from './social-meta';
import { youtubeClientSet, youtubeConnected } from './social-youtube';
import { tiktokConfigured } from './social-tiktok';
import type { Platform } from './social';

export type ConnectionStatus = { connected: boolean; detail: string };

/** Whether each platform is ready, and what is missing if not. */
export async function connectionStatus(): Promise<Record<Platform, ConnectionStatus>> {
  const s = await getSettings();
  const webhook = metaSecretsSet() && metaVerifyTokens().length > 0;
  const missing = (list: [boolean, string][]) => list.filter(([ok]) => !ok).map(([, name]) => name);
  const ig = missing([[instagramConfigured(), 'IG_ACCESS_TOKEN'], [Boolean((process.env.IG_APP_SECRET ?? '').trim()), 'IG_APP_SECRET'], [webhook, 'IG_WEBHOOK_VERIFY_TOKEN']]);
  const fb = missing([[facebookConfigured(), 'FB_PAGE_ID / FB_PAGE_TOKEN'], [Boolean((process.env.FB_APP_SECRET ?? '').trim()), 'FB_APP_SECRET'], [webhook, 'a webhook verify token']]);
  const yt = await youtubeConnected();
  return {
    instagram: { connected: ig.length === 0, detail: ig.length ? `Missing: ${ig.join(', ')}` : 'Replies and DMs within seconds.' },
    facebook: { connected: fb.length === 0, detail: fb.length ? `Missing: ${fb.join(', ')}` : 'Replies and DMs within seconds.' },
    youtube: { connected: yt, detail: yt ? (s.yt_status || 'Public replies, checked every 15 minutes.') : youtubeClientSet() ? 'Press Connect YouTube.' : 'Missing: YT_CLIENT_ID / YT_CLIENT_SECRET' },
    tiktok: { connected: tiktokConfigured(), detail: tiktokConfigured() ? (s.tt_status || 'Public replies, checked every 15 minutes.') : 'Missing: TIKTOK_* keys (needs TikTok approval)' },
  };
}
