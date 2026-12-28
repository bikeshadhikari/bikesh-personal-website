import 'server-only';
import type { Platform, PollResult } from './social';
import { pollFacebook, pollInstagram } from './social-meta';
import { pollYouTube } from './social-youtube';
import { pollTikTok } from './social-tiktok';

/**
 * Check every connected platform for new comments; one failing never stops the
 * others. With `minutes`, only comments that recent are looked at, so a run
 * with nothing new never touches the database and lets it sleep (the
 * 15-minute schedule uses this; the daily run looks back the full week).
 */
export async function pollAll(minutes?: number): Promise<Record<Platform, PollResult | { error: string }>> {
  const since = minutes && minutes > 0 ? Date.now() - minutes * 60 * 1000 : undefined;
  const jobs: [Platform, () => Promise<PollResult>][] = [
    ['instagram', () => pollInstagram(since)], ['facebook', () => pollFacebook(since)],
    ['youtube', () => pollYouTube(since)], ['tiktok', () => pollTikTok(since)],
  ];
  const out = {} as Record<Platform, PollResult | { error: string }>;
  await Promise.all(jobs.map(async ([name, run]) => {
    try { out[name] = await run(); } catch (e) { out[name] = { error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }; }
  }));
  return out;
}
