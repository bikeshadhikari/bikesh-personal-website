import { metaSecretsSet, metaVerifyTokens, processMetaDelivery, validMetaSignature } from '@/lib/social-meta';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Meta webhook for Instagram comments and Facebook Page comments.
 * GET: Meta checks the URL once with the verify token.
 * POST: each new comment, signed with the app secret, so nobody else can make
 * the site send replies or DMs.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const given = q.get('hub.verify_token') ?? '';
  if (q.get('hub.mode') === 'subscribe' && given && metaVerifyTokens().includes(given)) {
    return new Response(q.get('hub.challenge') ?? '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!metaSecretsSet()) return new Response('Not configured', { status: 503 });
  if (!validMetaSignature(raw, request.headers.get('x-hub-signature-256') ?? '')) {
    return new Response('Bad signature', { status: 401 });
  }
  try {
    await processMetaDelivery(JSON.parse(raw));
  } catch { /* malformed body: nothing to do */ }
  return new Response('ok');
}
