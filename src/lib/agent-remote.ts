import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { sql } from './db';
import { ensureSchema } from './schema';
import { getSettings, saveSettings } from './settings';
import {
  ArticleSchema, SYSTEM_PROMPT, agentSetting, materialFor, on, pagesNeedingDescriptions, publish,
  publishTool, queueTechPosts, queueYouTube, saveDescriptions, submitIndexNow, type AgentJob,
  blogCategoryId as categoryIdFor,
} from './agent';
import { queueInstagram } from './instagram';

/*
 * The subscription mode of the SEO & blog agent.
 *
 * Instead of the website calling the Anthropic API (billed per use), a Claude
 * Code scheduled task — running on Bikesh's Claude subscription — does the
 * writing. Each morning it:
 *   GET  /api/agent/work          → the brief, the output format and the jobs to write
 *   POST /api/agent/publish       → one finished article per job
 *   POST /api/agent/fail          → when a job cannot be written
 *   POST /api/agent/descriptions  → search descriptions for older pages
 * Every call carries "Authorization: Bearer <AGENT_TOKEN>". The token lives in
 * Vercel and, for the scheduled task, as a network secret that the session's
 * proxy adds to requests for this site, so it is never written in a prompt.
 */

/** The token as configured, forgiving what a copy-paste into Vercel tends to add. */
function configuredToken(): string {
  return (process.env.AGENT_TOKEN ?? '').trim().replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '').trim();
}

export function remoteEnabled(): boolean {
  return configuredToken().length >= 24;
}

/**
 * Why a request was refused, in words that point at the fix. Never says
 * anything about the token's value; only whether one is set, and whether the
 * one that arrived matches.
 */
export function remoteAuthProblem(request: Request): string | null {
  const token = configuredToken();
  if (!token) return 'AGENT_TOKEN is not set on this deployment. Add it in Vercel (Production) and redeploy.';
  if (token.length < 24) return 'AGENT_TOKEN on this deployment is shorter than 24 characters. Use a longer value in Vercel and in the scheduled task, then redeploy.';
  const header = request.headers.get('authorization') ?? '';
  if (!header.trim()) return 'No Authorization header arrived. The scheduled task has no token saved for this host.';
  const given = header.trim().replace(/^Bearer\s+/i, '').trim();
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  if (a.length === b.length && timingSafeEqual(a, b)) return null;
  return 'The token sent does not match AGENT_TOKEN on this deployment. Enter the same value in Vercel and in the scheduled task, then redeploy.';
}

export function remoteAuthorized(request: Request): boolean {
  return remoteAuthProblem(request) === null;
}

async function note(line: string): Promise<void> {
  const s = await getSettings();
  const today = new Date().toISOString().slice(0, 10);
  const previous = (s.agent_last_run ?? '').slice(0, 10) === today ? (s.agent_last_report ?? '') : '';
  await saveSettings({
    agent_last_run: new Date().toISOString(),
    agent_last_report: `${previous}${previous ? '\n' : ''}${line}`.slice(-2000),
  }, 'agent');
}

/** Collect new material, then hand out up to `limit` jobs to write. */
export async function claimWork(limit: number) {
  await ensureSchema();
  const s = await getSettings();
  if (!on(s, 'agent_enabled')) {
    return { enabled: false, jobs: [], descriptions: [], message: 'The agent is switched off in the dashboard.' };
  }

  await sql`UPDATE agent_jobs SET status = 'queued'
    WHERE status = 'running' AND started_at < NOW() - INTERVAL '3 hours' AND attempts < 3`;
  await sql`UPDATE agent_jobs SET status = 'failed', error = 'Handed out three times without an article coming back.'
    WHERE status = 'running' AND started_at < NOW() - INTERVAL '3 hours'`;

  const found: string[] = [];
  if (on(s, 'agent_from_tech')) {
    const n = await queueTechPosts();
    if (n) found.push(`${n} Simplified Tech post(s)`);
  }
  if (on(s, 'agent_instagram')) {
    try {
      const { added } = await queueInstagram();
      if (added) found.push(`${added} Instagram reel(s)`);
    } catch { /* tried again tomorrow */ }
  }
  const channel = agentSetting(s, 'agent_youtube_channel_id').trim();
  if (channel) {
    try {
      const n = await queueYouTube(channel);
      if (n) found.push(`${n} YouTube video(s)`);
    } catch { /* the feed is retried tomorrow */ }
  }

  const max = Math.min(5, Math.max(1, limit || Number(agentSetting(s, 'agent_jobs_per_run')) || 1));
  const jobs = await sql<AgentJob[]>`
    UPDATE agent_jobs SET status = 'running', started_at = NOW(), attempts = attempts + 1, error = ''
    WHERE id IN (SELECT id FROM agent_jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT ${max} FOR UPDATE SKIP LOCKED)
    RETURNING *`;

  const out = [];
  for (const job of jobs) {
    out.push({ id: job.id, target: job.target, title: job.title, material: await materialFor(job) });
  }
  const descriptions = on(s, 'agent_seo_pass') ? await pagesNeedingDescriptions(8) : [];
  await note(`Scheduled task picked up ${out.length} article(s)${found.length ? `; new material: ${found.join(', ')}` : ''}.`);

  return {
    enabled: true,
    brief: SYSTEM_PROMPT,
    standing_instructions: agentSetting(s, 'agent_instructions').trim(),
    article_format: publishTool.input_schema,
    jobs: out,
    descriptions,
    categories: (await sql<{ name: string }[]>`SELECT name FROM categories ORDER BY name`).map((c) => c.name)
      .filter((n) => !/simplified tech/i.test(n)),
    descriptions_rule: 'One meta_description per page: 120–155 characters, plain English, specific to the page, active voice, no hype, no invented facts.',
  };
}

export async function completeJob(jobId: number, input: unknown) {
  const parsed = ArticleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 422, error: parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
  }
  const rows = await sql<AgentJob[]>`SELECT * FROM agent_jobs WHERE id = ${jobId}`;
  const job = rows[0];
  if (!job) return { ok: false, status: 404, error: 'No such job.' };
  if (job.status === 'done') return { ok: false, status: 409, error: 'This job is already published.' };

  const s = await getSettings();
  const urls = await publish(job, parsed.data, s);
  await sql`UPDATE agent_jobs SET status = 'done', finished_at = NOW(), usage_note = 'Written by the scheduled task (Claude subscription)',
    title = CASE WHEN title = '' THEN ${parsed.data.title.slice(0, 300)} ELSE title END WHERE id = ${jobId}`;
  let indexed = '';
  if (on(s, 'agent_indexnow') && urls.length) {
    try { indexed = await submitIndexNow(urls); } catch { indexed = 'IndexNow unreachable'; }
  }
  await note(`Published “${parsed.data.title}”.${indexed ? ` ${indexed}.` : ''}`);
  return { ok: true, status: 200, urls, indexed };
}

export async function failJob(jobId: number, error: string, skipped = false) {
  const text = skipped ? `Skipped: ${error.slice(0, 480) || 'not a technology explainer.'}` : (error.slice(0, 500) || 'Not written.');
  await sql`UPDATE agent_jobs SET status = ${skipped ? 'skipped' : 'failed'}, finished_at = NOW(), error = ${text}
    WHERE id = ${jobId} AND status = 'running'`;
  await note(`Job ${jobId} ${skipped ? 'skipped (not a tech explainer)' : 'not written'}: ${error.slice(0, 200)}`);
}

/**
 * An article Bikesh asked for himself (through the scheduled task or a chat
 * with Claude). Queued at the front, and written whatever the topic.
 */
export async function requestArticle(input: { title: string; text: string; url: string; target: string }) {
  await ensureSchema();
  const target = ['both', 'blog', 'tech'].includes(input.target) ? input.target : 'both';
  const rows = await sql<{ id: number }[]>`
    INSERT INTO agent_jobs (source, target, title, source_text, source_url, created_at)
    VALUES ('request', ${target}, ${input.title.slice(0, 300)}, ${input.text.slice(0, 40000)}, ${input.url.slice(0, 500)},
            NOW() - INTERVAL '30 days')
    ON CONFLICT DO NOTHING RETURNING id`;
  if (rows[0]) await note(`Requested article queued: ${input.title || input.url}`);
  return rows[0]?.id ?? null;
}

/**
 * A finished Tech Explainer episode sent by the project's own scheduled task.
 * `episode` is a stable id (e.g. the episode folder name), so the same
 * episode is never queued twice. The topic and duplicate rules apply.
 */
export async function receiveEpisode(input: { episode: string; title: string; text: string; url: string }) {
  await ensureSchema();
  const key = `tech-explainer:${input.episode.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 120)}`;
  const rows = await sql<{ id: number }[]>`
    INSERT INTO agent_jobs (source, target, title, source_text, source_url, created_at)
    VALUES ('episode', 'both', ${input.title.slice(0, 300)},
            ${(input.url ? `Video: ${input.url}\n\n` : '') + input.text.slice(0, 40000)}, ${key}, NOW() - INTERVAL '20 days')
    ON CONFLICT DO NOTHING RETURNING id`;
  if (rows[0]) await note(`Episode received from the Tech Explainer project: ${input.title}`);
  return rows[0]?.id ?? null;
}

export async function receivedEpisodes(): Promise<string[]> {
  await ensureSchema();
  const rows = await sql<{ source_url: string }[]>`
    SELECT source_url FROM agent_jobs WHERE source = 'episode' ORDER BY created_at`;
  return rows.map((r) => r.source_url.replace(/^tech-explainer:/, ''));
}

/** Move articles into topic categories: [{ slug, category }]. Creates categories as needed. */
export async function categorize(items: { slug: string; category: string }[]) {
  await ensureSchema();
  const done: string[] = [];
  for (const it of items) {
    const name = String(it.category ?? '').trim().slice(0, 60);
    const slug = String(it.slug ?? '').trim();
    if (!name || !slug || /simplified tech/i.test(name)) continue;
    const id = await categoryIdFor(name);
    const rows = await sql<{ slug: string }[]>`UPDATE posts SET category_id = ${id}, brand_thumb = brand_thumb OR source_tech_id IS NOT NULL
      WHERE slug = ${slug} RETURNING slug`;
    if (rows[0]) done.push(`${slug} → ${name}`);
  }
  return done;
}

export async function storeDescriptions(items: { key: string; meta_description: string }[]) {
  const map = new Map(items.filter((i) => /^[pt]\d+$/.test(i.key)).map((i) => [i.key, String(i.meta_description ?? '')]));
  const urls = await saveDescriptions(map);
  const s = await getSettings();
  if (on(s, 'agent_indexnow') && urls.length) {
    try { await submitIndexNow(urls); } catch { /* next time */ }
  }
  if (urls.length) await note(`Wrote search descriptions for ${urls.length} older page(s).`);
  return urls;
}
