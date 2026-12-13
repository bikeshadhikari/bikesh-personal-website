import 'server-only';
import { ensureSchema } from './schema';
import type { Platform, PollResult } from './social';
import { pollFacebook, pollInstagram } from './social-meta';
import { pollYouTube } from './social-youtube';
import { pollTikTok } from './social-tiktok';

/** Check every connected platform for new comments; one failing never stops the others. */
export async function pollAll(): Promise<Record<Platform, PollResult | { error: string }>> {
  await ensureSchema();
  const jobs: [Platform, () => Promise<PollResult>][] = [
    ['instagram', pollInstagram], ['facebook', pollFacebook], ['youtube', pollYouTube], ['tiktok', pollTikTok],
  ];
  const out = {} as Record<Platform, PollResult | { error: string }>;
  await Promise.all(jobs.map(async ([name, run]) => {
    try { out[name] = await run(); } catch (e) { out[name] = { error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }; }
  }));
  return out;
}
