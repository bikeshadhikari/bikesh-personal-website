import { cookies } from 'next/headers';
import { currentAutomationUser } from '@/lib/automation-auth';
import { youtubeFinishConnect } from '@/lib/social-youtube';

export const dynamic = 'force-dynamic';

/** Google sends Bikesh back here after "Allow"; keep the refresh token. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (msg: string) => Response.redirect(`${url.origin}/social-automation/connections?yt=${encodeURIComponent(msg)}`, 303);
  const user = await currentAutomationUser();
  if (!user) return Response.redirect(`${url.origin}/social-automation/login`, 303);
  const jar = await cookies();
  const expected = jar.get('yt_oauth_state')?.value;
  jar.delete('yt_oauth_state');
  if (url.searchParams.get('error')) return back(`Google: ${url.searchParams.get('error')}`);
  const code = url.searchParams.get('code');
  if (!code || !expected || url.searchParams.get('state') !== expected) return back('Sign-in expired; please try again.');
  const problem = await youtubeFinishConnect(code, `${url.origin}/api/social/youtube/callback`);
  return back(problem ? `Not connected: ${problem}` : 'YouTube connected.');
}
