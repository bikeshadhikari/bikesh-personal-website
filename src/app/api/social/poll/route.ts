import { pollAll } from '@/lib/social-poll';
import { remoteAuthProblem } from '@/lib/agent-remote';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/**
 * Checks Instagram, Facebook Page, YouTube and TikTok for new comments.
 * Called every 15 minutes by the free GitHub Actions schedule, daily by Vercel
 * Cron, or by the agent. Needs CRON_SECRET (or the agent token).
 */
export async function GET(request: Request) {
  const cron = (process.env.CRON_SECRET ?? '').trim();
  const viaCron = Boolean(cron) && request.headers.get('authorization') === `Bearer ${cron}`;
  if (!viaCron && remoteAuthProblem(request)) return new Response('Unauthorized', { status: 401 });
  return Response.json(await pollAll());
}

export const POST = GET;
