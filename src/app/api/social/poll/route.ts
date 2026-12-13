import { pollInstagram } from '@/lib/social';
import { remoteAuthProblem } from '@/lib/agent-remote';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

/** Daily safety net (Vercel Cron, or the agent token): handle comments the webhook missed. */
export async function GET(request: Request) {
  const cron = process.env.CRON_SECRET;
  const viaCron = Boolean(cron) && request.headers.get('authorization') === `Bearer ${cron}`;
  if (!viaCron && remoteAuthProblem(request)) return new Response('Unauthorized', { status: 401 });
  return Response.json(await pollInstagram());
}
