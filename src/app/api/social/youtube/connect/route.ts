import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { currentAutomationUser } from '@/lib/automation-auth';
import { youtubeAuthUrl } from '@/lib/social-youtube';

export const dynamic = 'force-dynamic';

/** Dashboard → Connect YouTube: off to Google's sign-in (signed-in Social Media Automation users only). */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const user = await currentAutomationUser();
  if (!user) return Response.redirect(`${origin}/social-automation/login`, 303);
  const state = randomBytes(18).toString('base64url');
  const url = youtubeAuthUrl(`${origin}/api/social/youtube/callback`, state);
  if (!url) return Response.redirect(`${origin}/social-automation/connections?yt=${encodeURIComponent('Add YT_CLIENT_ID and YT_CLIENT_SECRET in Vercel first.')}`, 303);
  (await cookies()).set('yt_oauth_state', state, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/' });
  return Response.redirect(url, 303);
}
