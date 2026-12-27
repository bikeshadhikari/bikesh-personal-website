import 'server-only';
import { sql } from './db';
import { cached } from './cache';

/*
 * Scheduled publishing with cached pages.
 *
 * Queries for live posts compare published_at with NOW(), and a cached answer
 * would keep hiding a post scheduled for later in the day. So the publish
 * times still to come are cached too, and every cached post query includes the
 * latest of them that has already passed. When a scheduled time arrives, that
 * value changes, the queries miss the cache once, and the post appears.
 */
const upcoming = cached('schedule', async (): Promise<number[]> => {
  const rows = await sql<{ at: Date }[]>`
    SELECT published_at AS at FROM posts WHERE status = 'published' AND published_at > NOW()
    UNION ALL
    SELECT published_at AS at FROM tech_links WHERE status = 'published' AND published_at > NOW()`;
  return rows.map((r) => new Date(r.at).getTime()).filter(Number.isFinite);
});

/** A value that changes whenever a scheduled post goes live. */
export async function scheduleEpoch(): Promise<number> {
  let times: number[] = [];
  try {
    times = await upcoming();
  } catch {
    return 0; // the query itself will report the problem
  }
  const now = Date.now();
  return times.filter((t) => t <= now).reduce((max, t) => Math.max(max, t), 0);
}
