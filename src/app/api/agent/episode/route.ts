import { receiveEpisode, receivedEpisodes, remoteAuthProblem } from '@/lib/agent-remote';

export const dynamic = 'force-dynamic';

/** GET: ids of episodes already received. POST { episode, title, text, url? }: send one finished episode. */
export async function GET(request: Request) {
  const problem = remoteAuthProblem(request);
  if (problem) return Response.json({ error: 'Unauthorized', reason: problem }, { status: 401 });
  return Response.json({ received: await receivedEpisodes() });
}

export async function POST(request: Request) {
  const problem = remoteAuthProblem(request);
  if (problem) return Response.json({ error: 'Unauthorized', reason: problem }, { status: 401 });
  let body: { episode?: unknown; title?: unknown; text?: unknown; url?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'Send JSON.' }, { status: 400 }); }
  const episode = String(body.episode ?? '').trim();
  const title = String(body.title ?? '').trim();
  const text = String(body.text ?? '').trim();
  const url = String(body.url ?? '').trim();
  if (!episode || !title || !text) return Response.json({ error: 'episode, title and text are required.' }, { status: 400 });
  if (url && !/^https:\/\//i.test(url)) return Response.json({ error: 'url must start with https://' }, { status: 400 });
  const id = await receiveEpisode({ episode, title, text, url });
  return Response.json({ ok: true, job_id: id, note: id ? 'Queued; the Blog agent writes it on its next run.' : 'Already received.' });
}
