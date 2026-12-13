import { createHmac, timingSafeEqual } from 'node:crypto';
import { handleInstagramComment } from '@/lib/social';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Instagram webhook (Meta). GET: Meta checks the URL once with the verify
 * token. POST: Meta sends each new comment; the signature is checked with the
 * app secret, so nobody else can make the site send DMs.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const expected = (process.env.IG_WEBHOOK_VERIFY_TOKEN ?? '').trim();
  if (expected && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === expected) {
    return new Response(q.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

type Change = { field?: string; value?: {
  id?: string; text?: string; parent_id?: string; from?: { id?: string; username?: string }; media?: { id?: string };
} };

export async function POST(request: Request) {
  const raw = await request.text();
  const secret = (process.env.IG_APP_SECRET ?? '').trim();
  const sig = request.headers.get('x-hub-signature-256') ?? '';
  if (!secret) return new Response('Not configured', { status: 503 });
  const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response('Bad signature', { status: 401 });

  let body: { entry?: { changes?: Change[] }[] };
  try { body = JSON.parse(raw); } catch { return new Response('ok'); }
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'comments' || !change.value?.id) continue;
      const v = change.value;
      try {
        await handleInstagramComment({
          commentId: String(v.id), mediaId: String(v.media?.id ?? ''), text: String(v.text ?? ''),
          username: String(v.from?.username ?? ''), fromId: String(v.from?.id ?? ''), parentId: v.parent_id,
        });
      } catch { /* logged comments are retried by the daily check */ }
    }
  }
  return new Response('ok');
}
