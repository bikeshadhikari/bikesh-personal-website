import Link from 'next/link';
import Frame from './Frame';
import { checkNowAction } from './actions';
import { requireAutomationUser } from '@/lib/automation-auth';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/schema';
import { getSettings } from '@/lib/settings';
import { connectionStatus } from '@/lib/social-status';
import { PLATFORM_NAMES, type Platform } from '@/lib/social';

export const dynamic = 'force-dynamic';
export const metadata = { title: { absolute: 'Overview · Social Media Automation' } };

export default async function AutomationHome({ searchParams }: { searchParams: Promise<{ checked?: string }> }) {
  const user = await requireAutomationUser();
  const q = await searchParams;
  await ensureSchema();
  const [status, s, counts, recent] = await Promise.all([
    connectionStatus(),
    getSettings(),
    sql<{ platform: string; rules: number; week: number; sent: number }[]>`
      SELECT p.platform,
        (SELECT COUNT(*)::int FROM social_rules r WHERE r.platform = p.platform AND r.enabled) AS rules,
        (SELECT COUNT(*)::int FROM social_events e WHERE e.platform = p.platform AND e.created_at > NOW() - INTERVAL '7 days') AS week,
        (SELECT COUNT(*)::int FROM social_events e WHERE e.platform = p.platform AND e.rule_id IS NOT NULL AND e.created_at > NOW() - INTERVAL '7 days') AS sent
      FROM (VALUES ('instagram'), ('facebook'), ('youtube'), ('tiktok')) AS p(platform)`,
    sql<{ id: number; platform: string; username: string; comment: string; result: string; created_at: Date }[]>`
      SELECT id, platform, username, comment, result, created_at FROM social_events
      WHERE rule_id IS NOT NULL ORDER BY created_at DESC LIMIT 8`,
  ]);
  let last: { at?: string; result?: unknown } = {};
  try { last = JSON.parse(s.social_last_check || '{}'); } catch { /* none yet */ }
  const byPlatform = Object.fromEntries(counts.map((c) => [c.platform, c]));

  return (
    <Frame user={user} current="/social-automation">
      <div className="ad-head">
        <div>
          <h1>Overview</h1>
          <p>Keyword comments get an automatic reply and/or DM, through each platform’s official free API. No passwords are stored.</p>
        </div>
        <form action={checkNowAction}><button className="ad-btn primary" type="submit">Check all now</button></form>
      </div>
      {q.checked && last.at && (
        <div className="ad-alert"><strong>Checked {last.at.slice(0, 16).replace('T', ' ')} UTC</strong>
          <pre>{JSON.stringify(last.result, null, 2)}</pre></div>
      )}

      <div className="ad-grid four">
        {(Object.keys(PLATFORM_NAMES) as Platform[]).map((p) => (
          <div className="ad-card" key={p}>
            <div className="ad-row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ margin: 0 }}>{PLATFORM_NAMES[p]}</h2>
              <span className={`ad-pill ${status[p].connected ? 'on' : 'off'}`}>{status[p].connected ? 'Connected' : 'Not connected'}</span>
            </div>
            <p className="ad-muted" style={{ margin: '.5rem 0 .75rem' }}>{status[p].detail}</p>
            <div className="ad-row" style={{ gap: '1.25rem' }}>
              <div><div className="ad-stat">{byPlatform[p]?.rules ?? 0}</div><span className="ad-muted">rules on</span></div>
              <div><div className="ad-stat">{byPlatform[p]?.sent ?? 0}</div><span className="ad-muted">answered (7 days)</span></div>
            </div>
            <div className="ad-row" style={{ marginTop: '.75rem' }}>
              <Link className="ad-btn small" href={`/social-automation/rules/new?platform=${p}`}>+ Rule</Link>
              {!status[p].connected && <Link className="ad-btn small" href={`/social-automation/connections#${p}`}>Connect</Link>}
            </div>
          </div>
        ))}
      </div>

      <div className="ad-card" style={{ marginTop: '1rem' }}>
        <div className="ad-row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Latest automatic answers</h2>
          <Link href="/social-automation/log">Full log →</Link>
        </div>
        {recent.length === 0 ? <p className="ad-muted" style={{ marginTop: '.5rem' }}>Nothing sent yet.</p> : (
          <table className="ad-table" style={{ marginTop: '.5rem' }}>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td data-label="Platform">{PLATFORM_NAMES[r.platform as Platform] ?? r.platform}</td>
                  <td data-label="From">{r.username}</td>
                  <td data-label="Comment">{r.comment}</td>
                  <td data-label="Result"><span className={`ad-pill plain ${/failed/.test(r.result) ? 'off' : 'on'}`}>{r.result}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Frame>
  );
}
