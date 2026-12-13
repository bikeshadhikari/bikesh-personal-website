import { headers } from 'next/headers';
import Frame from '../Frame';
import { disconnectYouTubeAction } from '../actions';
import { requireAutomationUser } from '@/lib/automation-auth';
import { connectionStatus, type ConnectionStatus } from '@/lib/social-status';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Connections' };

function Head({ title, s }: { title: string; s: ConnectionStatus }) {
  return (
    <>
      <div className="ad-row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <span className={`ad-pill ${s.connected ? 'on' : 'off'}`}>{s.connected ? 'Connected' : 'Not connected'}</span>
      </div>
      <p className="ad-muted" style={{ margin: '.4rem 0 0' }}>{s.detail}</p>
    </>
  );
}

export default async function Connections({ searchParams }: { searchParams: Promise<{ yt?: string }> }) {
  const user = await requireAutomationUser();
  const q = await searchParams;
  const status = await connectionStatus();
  // The address this page is open on (www…): Meta does not follow redirects, and
  // Google needs the exact address the Connect button uses.
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const webhook = `${origin}/api/social/meta/webhook`;

  return (
    <Frame user={user} current="/social-automation/connections">
      <div className="ad-head">
        <div><h1>Connections</h1><p>One-time setup per platform. Keys go in Vercel → your project → Settings → Environment Variables, then Redeploy.</p></div>
      </div>
      {q.yt && <p className="ad-alert">{q.yt}</p>}

      <div className="ad-grid two">
        <section className="ad-card" id="instagram">
          <Head title="Instagram — reply + DM" s={status.instagram} />
          <ol className="ad-steps">
            <li>Instagram app → Settings → Messages and story replies → Message controls → Connected tools: allow access to messages.</li>
            <li>developers.facebook.com → your app → Instagram → API setup with Instagram login: add <code>instagram_business_manage_comments</code> and <code>instagram_business_manage_messages</code>, then Generate token (starts with <code>IGAA</code>) → <code>IG_ACCESS_TOKEN</code>.</li>
            <li>Same page → Webhooks: Callback URL <code>{webhook}</code>, Verify token = any text you choose, also saved as <code>IG_WEBHOOK_VERIFY_TOKEN</code>. Subscribe to <code>comments</code>.</li>
            <li>Instagram app secret (same page) → <code>IG_APP_SECRET</code>.</li>
          </ol>
        </section>

        <section className="ad-card" id="facebook">
          <Head title="Facebook Page — reply + DM" s={status.facebook} />
          <p className="ad-muted" style={{ marginTop: '.5rem' }}>Facebook Pages only. Facebook offers no API for personal or professional-mode profiles.</p>
          <ol className="ad-steps">
            <li>Same Meta app → Use cases: add “Manage everything on your Page” and “Engage with customers on Messenger from Meta”.</li>
            <li>Graph API Explorer → Get Page access token with <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_read_user_content</code>, <code>pages_manage_engagement</code>, <code>pages_messaging</code>, <code>pages_manage_metadata</code>. Extend it in the Access Token Debugger, then call <code>me/accounts</code>: that Page token does not expire → <code>FB_PAGE_TOKEN</code>; the Page id → <code>FB_PAGE_ID</code>.</li>
            <li>App settings → Basic → App secret → <code>FB_APP_SECRET</code>.</li>
            <li>Webhooks → Page: Callback URL <code>{webhook}</code>, same verify token, subscribe to <code>feed</code>. Then in Graph API Explorer: <code>POST {'{page-id}'}/subscribed_apps?subscribed_fields=feed</code>.</li>
          </ol>
        </section>

        <section className="ad-card" id="youtube">
          <Head title="YouTube — public reply" s={status.youtube} />
          <p className="ad-muted" style={{ marginTop: '.5rem' }}>YouTube has no DMs. Free quota allows about 150 replies a day.</p>
          <ol className="ad-steps">
            <li>console.cloud.google.com → new project → APIs → enable “YouTube Data API v3”.</li>
            <li>OAuth consent screen: External; then <strong>Publish app</strong>. If it stays in “Testing”, Google ends the connection after 7 days.</li>
            <li>Credentials → Create OAuth client ID → Web application. Authorised redirect URI: <code>{origin}/api/social/youtube/callback</code>. ID and secret → <code>YT_CLIENT_ID</code>, <code>YT_CLIENT_SECRET</code>; redeploy.</li>
            <li>Press Connect and sign in with the Google account that owns @bikeshadh.</li>
          </ol>
          <div className="ad-row" style={{ marginTop: '.75rem' }}>
            <a className="ad-btn primary" href="/api/social/youtube/connect">{status.youtube.connected ? 'Reconnect YouTube' : 'Connect YouTube'}</a>
            {status.youtube.connected && <form action={disconnectYouTubeAction} className="inline"><button className="ad-btn" type="submit">Disconnect</button></form>}
          </div>
        </section>

        <section className="ad-card" id="tiktok">
          <Head title="TikTok — public reply" s={status.tiktok} />
          <p className="ad-muted" style={{ marginTop: '.5rem' }}>TikTok has no DM API. Needs a TikTok Business account and TikTok’s approval of a developer app; TikTok decides who gets access.</p>
          <ol className="ad-steps">
            <li>TikTok app → Settings → Account → Switch to Business Account.</li>
            <li>business-api.tiktok.com → register as a developer → create an app with the TikTok Accounts scopes for comments and videos; wait for approval.</li>
            <li>Authorise your account; App ID, Secret, refresh token and the account’s open id → <code>TIKTOK_APP_ID</code>, <code>TIKTOK_APP_SECRET</code>, <code>TIKTOK_REFRESH_TOKEN</code>, <code>TIKTOK_BUSINESS_ID</code>.</li>
          </ol>
        </section>
      </div>

      <div className="ad-card" style={{ marginTop: '1rem' }}>
        <h2>Automatic checks</h2>
        <p className="ad-muted">Instagram and Facebook arrive instantly by webhook. Every 15 minutes a free GitHub Actions schedule also checks all four
          (needed for YouTube and TikTok). It uses <code>CRON_SECRET</code>: add the same value on GitHub → repository → Settings → Secrets and variables → Actions.</p>
      </div>
    </Frame>
  );
}
