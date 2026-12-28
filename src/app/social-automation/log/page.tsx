import Link from 'next/link';
import Frame from '../Frame';
import { requireAutomationUser } from '@/lib/automation-auth';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/schema';
import { PLATFORM_NAMES, type Platform } from '@/lib/social';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Activity log' };

type Row = { id: number; platform: string; username: string; comment: string; result: string; created_at: Date; rule: string | null };
const PER_PAGE = 50;

export default async function ActivityLog({ searchParams }: { searchParams: Promise<{ p?: string; platform?: string; page?: string }> }) {
  const user = await requireAutomationUser();
  const q = await searchParams;
  const platform = q.platform && q.platform in PLATFORM_NAMES ? q.platform : '';
  const page = Math.max(1, Number(q.page) || 1);
  await ensureSchema();
  const rows = await sql<Row[]>`
    SELECT e.id, e.platform, e.username, e.comment, e.result, e.created_at, r.name AS rule
    FROM social_events e LEFT JOIN social_rules r ON r.id = e.rule_id
    WHERE ${platform ? sql`e.platform = ${platform}` : sql`TRUE`}
    ORDER BY e.created_at DESC LIMIT ${PER_PAGE + 1} OFFSET ${(page - 1) * PER_PAGE}`;
  const more = rows.length > PER_PAGE;
  const link = (extra: Record<string, string>) => `/social-automation/log?${new URLSearchParams({ ...(platform ? { platform } : {}), ...extra })}`;
  return (
    <Frame user={user} current="/social-automation/log">
      <div className="ad-head"><div><h1>Activity log</h1><p>Every comment checked, and what was sent.</p></div></div>
      <div className="ad-row" style={{ marginBottom: '1rem' }}>
        <Link className={`ad-btn small${platform ? '' : ' primary'}`} href="/social-automation/log">All</Link>
        {Object.entries(PLATFORM_NAMES).map(([k, label]) => (
          <Link key={k} className={`ad-btn small${platform === k ? ' primary' : ''}`} href={`/social-automation/log?platform=${k}`}>{label}</Link>
        ))}
      </div>
      <div className="ad-card">
        {rows.length === 0 ? <p className="ad-muted">Nothing yet. Comments appear here as they come in.</p> : (
          <table className="ad-table">
            <thead><tr><th>When</th><th>Platform</th><th>From</th><th>Comment</th><th>Rule</th><th>What happened</th></tr></thead>
            <tbody>
              {rows.slice(0, PER_PAGE).map((r) => (
                <tr key={r.id}>
                  <td data-label="When">{new Date(r.created_at).toISOString().slice(0, 16).replace('T', ' ')} UTC</td>
                  <td data-label="Platform">{PLATFORM_NAMES[r.platform as Platform] ?? r.platform}</td>
                  <td data-label="From">{r.username || '—'}</td>
                  <td data-label="Comment">{r.comment}</td>
                  <td data-label="Rule">{r.rule ?? '—'}</td>
                  <td data-label="Result"><span className={`ad-pill plain ${/failed/.test(r.result) ? 'off' : /ok/.test(r.result) ? 'on' : ''}`}>{r.result}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="ad-row" style={{ marginTop: '1rem' }}>
        {page > 1 && <Link className="ad-btn small" href={link({ page: String(page - 1) })}>← Newer</Link>}
        {more && <Link className="ad-btn small" href={link({ page: String(page + 1) })}>Older →</Link>}
      </div>
    </Frame>
  );
}
