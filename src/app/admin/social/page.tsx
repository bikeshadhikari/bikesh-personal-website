import Link from 'next/link';
import { redirect } from 'next/navigation';
import Shell from '@/components/admin/Shell';
import { currentUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { instagramConfigured } from '@/lib/instagram';
import { facebookConfigured, metaSecretsSet, metaVerifyTokens } from '@/lib/social-meta';
import { youtubeClientSet, youtubeConnected } from '@/lib/social-youtube';
import { tiktokConfigured } from '@/lib/social-tiktok';
import { headers } from 'next/headers';
import { checkNowAction, disconnectYouTubeAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Comment automation – connections' };

function Status({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return <p className={ok ? 'muted' : 'field-hint'}><strong>{ok ? '● Connected' : '○ Not connected'}</strong> — {children}</p>;
}

export default async function SocialConnectionsPage({ searchParams }: { searchParams: Promise<{ yt?: string; checked?: string }> }) {
  const user = await currentUser();
  if (user?.role !== 'admin') redirect('/admin');
  const q = await searchParams;
  const s = await getSettings();
  // The address this page is open on (www…): Meta does not follow redirects, and
  // Google needs the exact same address the Connect button uses.
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const webhook = `${origin}/api/social/meta/webhook`;
  const meta = metaSecretsSet() && metaVerifyTokens().length > 0;
  const yt = await youtubeConnected();
  let last: { at?: string; result?: unknown } = {};
  try { last = JSON.parse(s.social_last_check || '{}'); } catch { /* none yet */ }

  return (
    <Shell title="Comment automation – connections" current="social">
      <div className="welcome-card">
        <div>
          <h2>Comment automation</h2>
          <p>
            When someone comments a keyword, the website replies under the comment and/or sends them a DM, using each
            platform’s <strong>official, free API</strong> — no passwords, nothing paid. Write the keywords and messages
            in <Link href="/admin/social_rules">Comment automation</Link>; see everything it did in the{' '}
            <Link href="/admin/social_events">Comment log</Link>. Instagram and Facebook answer within seconds; YouTube
            and TikTok are checked every 15 minutes.
          </p>
        </div>
        <div className="welcome-actions">
          <form action={checkNowAction}><button className="btn btn-primary" type="submit">Check all now</button></form>
        </div>
      </div>

      {q.yt && <div className="alert">{q.yt}</div>}
      {q.checked && last.at && (
        <div className="alert"><strong>Checked {last.at.slice(0, 16).replace('T', ' ')} UTC:</strong>
          <pre className="agent-report">{JSON.stringify(last.result, null, 2)}</pre></div>
      )}

      <div className="panel-grid">
        <section className="panel">
          <div className="panel-head"><h3>Instagram — reply + DM</h3></div>
          <Status ok={instagramConfigured() && meta}>
            {instagramConfigured() ? 'token set' : 'IG_ACCESS_TOKEN missing'}; {meta ? 'webhook secret set' : 'IG_APP_SECRET / IG_WEBHOOK_VERIFY_TOKEN missing'}.
          </Status>
          <ol className="field-hint">
            <li>Instagram app → Settings → Privacy → Messages: allow access to messages (Connected tools).</li>
            <li>developers.facebook.com → your app → Instagram → API setup with Instagram login: add permissions
              <code>instagram_business_manage_comments</code> and <code>instagram_business_manage_messages</code>, then Generate token
              (starts with <code>IGAA</code>) → Vercel <code>IG_ACCESS_TOKEN</code>.</li>
            <li>Same page → Webhooks: Callback URL <code>{webhook}</code>, Verify token = your <code>IG_WEBHOOK_VERIFY_TOKEN</code>; subscribe to <code>comments</code>.</li>
            <li>App settings → Basic → Instagram app secret → Vercel <code>IG_APP_SECRET</code>.</li>
          </ol>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>Facebook Page — reply + DM</h3></div>
          <Status ok={facebookConfigured() && meta}>
            {facebookConfigured() ? 'Page token set' : 'FB_PAGE_ID / FB_PAGE_TOKEN missing'}{(process.env.FB_APP_SECRET ?? '').trim() ? '' : '; FB_APP_SECRET missing'}.
          </Status>
          <p className="field-hint">Pages only — Facebook gives no API for personal or professional-mode profiles.</p>
          <ol className="field-hint">
            <li>Same Meta app → Add use case “Engage with customers on Messenger from Meta” and “Manage everything on your Page”.</li>
            <li>Graph API Explorer: choose the app, “Get Page access token”, tick <code>pages_show_list</code>, <code>pages_read_engagement</code>,
              <code>pages_read_user_content</code>, <code>pages_manage_engagement</code>, <code>pages_messaging</code>, <code>pages_manage_metadata</code>.
              Extend it to long-lived in the Access Token Debugger, then call <code>me/accounts</code> — that Page token never expires.
              Put it in <code>FB_PAGE_TOKEN</code> and the Page id in <code>FB_PAGE_ID</code>.</li>
            <li>App settings → Basic → App secret → <code>FB_APP_SECRET</code>.</li>
            <li>Webhooks → Page: Callback URL <code>{webhook}</code>, same verify token; subscribe to <code>feed</code>. Then
              <code>POST /{'{page-id}'}/subscribed_apps?subscribed_fields=feed</code> with the Page token.</li>
          </ol>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>YouTube — public reply</h3></div>
          <Status ok={yt}>{yt ? s.yt_status || 'ready.' : youtubeClientSet() ? 'press Connect YouTube.' : 'YT_CLIENT_ID / YT_CLIENT_SECRET missing.'}</Status>
          <p className="field-hint">YouTube has no DMs, so only the public reply is sent. Free quota: about 150 replies a day.</p>
          <ol className="field-hint">
            <li>console.cloud.google.com → new project → enable “YouTube Data API v3”.</li>
            <li>OAuth consent screen: External, add yourself as test user, then <strong>Publish app</strong> (in “Testing” Google expires the sign-in after 7 days).</li>
            <li>Credentials → OAuth client ID → Web application. Authorised redirect URI: <code>{origin}/api/social/youtube/callback</code>.
              Copy the ID and secret to Vercel <code>YT_CLIENT_ID</code> / <code>YT_CLIENT_SECRET</code>, redeploy.</li>
            <li>Come back here and press Connect; sign in with the Google account that owns @bikeshadh.</li>
          </ol>
          <div className="welcome-actions">
            <a className="btn btn-primary" href="/api/social/youtube/connect">{yt ? 'Reconnect YouTube' : 'Connect YouTube'}</a>
            {yt && <form action={disconnectYouTubeAction}><button className="btn" type="submit">Disconnect</button></form>}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>TikTok — public reply</h3></div>
          <Status ok={tiktokConfigured()}>{tiktokConfigured() ? s.tt_status || 'ready.' : 'TIKTOK_* variables missing.'}</Status>
          <p className="field-hint">TikTok has no API for DMs, so only the public reply is sent. Needs a TikTok <strong>Business</strong> account
            and TikTok’s approval of a developer app with comment access — TikTok decides who gets it.</p>
          <ol className="field-hint">
            <li>Switch the TikTok account to Business (Settings → Account → Switch to Business Account).</li>
            <li>business-api.tiktok.com → become a developer → create an app with the “TikTok Accounts” scopes
              <code>comment.list</code>, <code>comment.list.manage</code>, <code>video.list</code>; wait for approval.</li>
            <li>Authorise your account with the app; put App ID, Secret, the refresh token and the account’s open id in
              <code>TIKTOK_APP_ID</code>, <code>TIKTOK_APP_SECRET</code>, <code>TIKTOK_REFRESH_TOKEN</code>, <code>TIKTOK_BUSINESS_ID</code>.</li>
          </ol>
        </section>
      </div>

      <p className="field-hint">
        Every 15 minutes a free GitHub Actions schedule calls <code>/api/social/poll</code> with <code>CRON_SECRET</code>
        (add the same value as the repository secret <code>CRON_SECRET</code> on GitHub). Vercel also runs it once a day.
      </p>
    </Shell>
  );
}
