import { registerView } from '@/lib/content';
import { countTechView } from '@/lib/tech';
import { registerPoliticalView } from '@/lib/political';
import { currentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Crawlers that do run scripts still say so in their user agent.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|python|curl|wget|httpclient/i;

/** One view from <ViewBeacon>. Always 204, so a reader never sees an error. */
export async function POST(request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  if (BOT.test(request.headers.get('user-agent') ?? '')) return done;
  let body: { kind?: unknown; id?: unknown };
  try { body = JSON.parse((await request.text()) || '{}'); } catch { return done; }
  const id = Number(body.id);
  if (body.kind === 'political') {
    await registerPoliticalView();
  } else if (Number.isSafeInteger(id) && id > 0) {
    if (body.kind === 'post') await registerView(id);
    // The owner's own visits to a Simplified Tech post were never counted.
    if (body.kind === 'tech' && !(await currentUser())) await countTechView(id);
  }
  return done;
}
