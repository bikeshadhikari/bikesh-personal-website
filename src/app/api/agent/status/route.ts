import { remoteAuthProblem } from '@/lib/agent-remote';
import { getSettings } from '@/lib/settings';
import { sql } from '@/lib/db';
import { instagramConfigured } from '@/lib/instagram';

export const dynamic = 'force-dynamic';

/** Read-only health check of the agent and its sources. Changes nothing. */
export async function GET(request: Request) {
  const problem = remoteAuthProblem(request);
  if (problem) return Response.json({ error: 'Unauthorized', reason: problem }, { status: 401 });
  const s = await getSettings();
  const counts = await sql<{ status: string; source: string; n: number }[]>`
    SELECT status, source, COUNT(*)::int AS n FROM agent_jobs GROUP BY status, source ORDER BY status, source`.catch(() => []);
  return Response.json({
    instagram: { token_in_vercel: instagramConfigured(), renewed_token_saved: Boolean(s.ig_token),
                 expires_at: s.ig_token_expires_at || null, status: s.ig_status || null },
    youtube: { setting: s.agent_youtube_channel_id || '(default @bikeshadh)', resolved: s.agent_youtube_resolved || null },
    last_run: s.agent_last_run || null,
    last_report: s.agent_last_report || null,
    jobs: counts,
  });
}
