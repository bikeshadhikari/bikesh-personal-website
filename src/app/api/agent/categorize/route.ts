import { categorize, remoteAuthProblem } from '@/lib/agent-remote';

export const dynamic = 'force-dynamic';

/** Move articles into topic categories: { items: [{ slug, category }] }. */
export async function POST(request: Request) {
  const problem = remoteAuthProblem(request);
  if (problem) return Response.json({ error: 'Unauthorized', reason: problem }, { status: 401 });
  let body: { items?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: 'Send JSON.' }, { status: 400 }); }
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  return Response.json({ ok: true, moved: await categorize(items as { slug: string; category: string }[]) });
}
