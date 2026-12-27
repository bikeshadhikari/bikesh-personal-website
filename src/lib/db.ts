import 'server-only';
import postgres from 'postgres';
import { clearSiteCache } from './cache';

/**
 * One Postgres client for the whole app, created the first time a query runs.
 *
 * Nothing connects when this module is imported. That matters at build time:
 * `next build` imports every page to read its configuration, and a client that
 * connected on import would fail the whole build on a machine with no
 * DATABASE_URL — which is exactly what a first deploy looks like before the
 * variable is added. Deferring it means the build succeeds and a missing
 * variable is reported at the moment a page actually asks for data.
 *
 * Serverless functions come and go, so the client is cached on globalThis to
 * survive hot reloads in development and module re-evaluation in production.
 * Keep `max` low: Neon's pooler multiplexes connections for us, and a large
 * pool per function instance is how serverless apps exhaust a database.
 */

declare global {
  // eslint-disable-next-line no-var
  var __sql: postgres.Sql | undefined;
}

function connect(): postgres.Sql {
  // Prefer the Neon-integration variable: Vercel updates it automatically when the
  // database password is rotated. DATABASE_URL stays as a fallback for other hosts.
  const url = process.env.PERSONAL_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Add a Postgres database to the project and paste its pooled connection string.',
    );
  }
  return postgres(url, {
    max: 3,
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // Required when talking through a connection pooler.
    ssl: url.includes('localhost') || url.includes('127.0.0.1') ? false : 'require',
    onnotice: () => {},
  });
}

function client(): postgres.Sql {
  globalThis.__sql ??= connect();
  return globalThis.__sql;
}

/*
 * Writes that change nothing a visitor sees. They must not clear the page
 * cache, or the counters and logs below would wake the database on every visit.
 */
const PRIVATE_TABLES = new Set([
  'login_attempts', 'messages', 'subscribers', 'agent_jobs', 'quiz_sessions', 'quiz_answers',
  'political_stats', 'social_events', 'social_media', 'automation_users',
]);

const WRITE = /^\s*(?:WITH\b[\s\S]*?\)\s*)?(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"?([a-z_]+)/i;

/** The table a statement writes to when it changes visible content, else null. */
export function contentWriteTable(text: string): string | null {
  const table = WRITE.exec(text)?.[1]?.toLowerCase();
  return table && !PRIVATE_TABLES.has(table) ? table : null;
}

/** Run the query; once it has succeeded, clear the page cache. */
function clearingAfter<T>(query: T): T {
  const pending = query as unknown as PromiseLike<unknown>;
  if (pending && typeof pending.then === 'function') {
    pending.then(() => clearSiteCache(), () => { /* the caller sees the error */ });
  }
  return query;
}

/**
 * Stands in for the client until one is needed. postgres.js is used both as a
 * tagged template (`sql\`SELECT …\``) and as an object (`sql.unsafe`, `sql.end`),
 * so both calling and property access are forwarded to the real client.
 *
 * Every write to visible content clears the page cache (lib/cache.ts) once it
 * has succeeded, so visitors never see stale content after a save, a publish
 * or a delete, whichever part of the code made it.
 */
export const sql: postgres.Sql = new Proxy(
  (() => {}) as unknown as postgres.Sql,
  {
    apply(_target, _thisArg, args: unknown[]) {
      const result = (client() as unknown as (...a: unknown[]) => unknown)(...args);
      const strings = args[0] as TemplateStringsArray | undefined;
      const isTemplate = Array.isArray(strings) && 'raw' in (strings as object);
      return isTemplate && contentWriteTable(strings[0]) ? clearingAfter(result) : result;
    },
    get(_target, property) {
      const real = client() as unknown as Record<string | symbol, unknown>;
      const value = real[property];
      if (property === 'unsafe' && typeof value === 'function') {
        return (text: string, ...rest: unknown[]) => {
          const result = (value as (...a: unknown[]) => unknown).call(real, text, ...rest);
          return contentWriteTable(text) ? clearingAfter(result) : result;
        };
      }
      if (property === 'begin' && typeof value === 'function') {
        // Transactions here always write content (tech blocks); clear once they commit.
        return (...a: unknown[]) => clearingAfter((value as (...x: unknown[]) => unknown).apply(real, a));
      }
      return typeof value === 'function' ? value.bind(real) : value;
    },
    has(_target, property) {
      return property in (client() as unknown as object);
    },
  },
);

/** The client without the cache hook: for counters that visitors cause. */
export function rawSql(): postgres.Sql {
  return client();
}

/** True once the schema has been created. Used by the setup flow. */
export async function isInstalled(): Promise<boolean> {
  try {
    const rows = await sql<{ count: string }[]>`
      SELECT COUNT(*)::text AS count FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name IN ('users', 'settings', 'menus')
    `;
    return Number(rows[0]?.count ?? 0) === 3;
  } catch {
    return false;
  }
}

export async function hasAnyUser(): Promise<boolean> {
  try {
    const rows = await sql<{ count: string }[]>`SELECT COUNT(*)::text AS count FROM users`;
    return Number(rows[0]?.count ?? 0) > 0;
  } catch {
    return false;
  }
}
