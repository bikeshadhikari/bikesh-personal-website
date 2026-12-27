import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';

/*
 * Public pages read their content through here, so a visit is answered from
 * Vercel's data cache instead of waking the database.
 *
 * Why: the database (Neon, free plan) is paid for in compute-hours. When every
 * visit, including the many from search engines and AI crawlers, ran queries,
 * the database never got to sleep and used up the month's allowance. Now it
 * is asked only when something changed: any write to content clears the whole
 * cache at once (see db.ts), and each entry is refreshed at most once a day
 * otherwise.
 *
 * Errors are never cached: a failed query throws through, so an outage does not
 * leave an empty page stored for a day.
 */

export const SITE_TAG = 'site-data';
const DAY = 60 * 60 * 24;

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** Cached values travel as JSON; dates come back as Date objects, as postgres.js returns them. */
function revive(text: string): unknown {
  return JSON.parse(text, (_key, value) => (typeof value === 'string' && ISO.test(value) ? new Date(value) : value));
}

/**
 * Wrap a read so its result is shared between visits. `name` must be unique
 * per function; the arguments become part of the key automatically.
 */
export function cached<A extends unknown[], R>(
  name: string,
  read: (...args: A) => Promise<R>,
  revalidate: number = DAY,
): (...args: A) => Promise<R> {
  const store = unstable_cache(async (...args: A) => JSON.stringify(await read(...args) ?? null), [`v1:${name}`], {
    tags: [SITE_TAG],
    revalidate,
  });
  return async (...args: A) => revive(await store(...args)) as R;
}

/** Throw the whole content cache away; the next visit reads fresh data. */
export function clearSiteCache(): void {
  try {
    revalidateTag(SITE_TAG);
  } catch {
    // Outside a request that allows it (e.g. while a page renders, or in a
    // script). Writes during a render only seed defaults, which the next real
    // save clears anyway.
  }
}
