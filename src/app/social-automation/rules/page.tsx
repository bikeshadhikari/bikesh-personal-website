import Link from 'next/link';
import Frame from '../Frame';
import { ruleOpAction } from '../actions';
import { requireAutomationUser } from '@/lib/automation-auth';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/schema';
import { PLATFORM_NAMES, type Platform, type SocialRule } from '@/lib/social';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Rules' };

export default async function Rules({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const user = await requireAutomationUser();
  const { saved } = await searchParams;
  await ensureSchema();
  const rules = await sql<(SocialRule & { uses: number })[]>`
    SELECT r.*, (SELECT COUNT(*)::int FROM social_events e WHERE e.rule_id = r.id) AS uses
    FROM social_rules r ORDER BY r.platform, (r.post_url = '') ASC, r.sort_order, r.id`;
  return (
    <Frame user={user} current="/social-automation/rules">
      <div className="ad-head">
        <div><h1>Rules</h1><p>Keyword → reply and/or DM. Rules for one post are tried before all-post rules.</p></div>
        <Link className="ad-btn primary" href="/social-automation/rules/new">+ New rule</Link>
      </div>
      {saved && <p className="ad-alert success">Rule saved.</p>}
      <div className="ad-card">
        {rules.length === 0 ? (
          <p className="ad-muted">No rules yet. <Link href="/social-automation/rules/new">Create the first one</Link>, e.g. keyword “link” → DM the link.</p>
        ) : (
          <table className="ad-table">
            <thead><tr><th>Rule</th><th>Platform</th><th>Keywords</th><th>Post</th><th>Used</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/social-automation/rules/${r.id}`}><strong>{r.name}</strong></Link></td>
                  <td data-label="Platform">{PLATFORM_NAMES[r.platform as Platform] ?? r.platform}</td>
                  <td data-label="Keywords"><code>{r.keywords}</code></td>
                  <td data-label="Post">{r.post_url ? <a href={r.post_url} target="_blank" rel="noreferrer">one post ↗</a> : 'all posts'}</td>
                  <td data-label="Used">{r.uses}×</td>
                  <td><span className={`ad-pill ${r.enabled ? 'on' : 'off'}`}>{r.enabled ? 'On' : 'Off'}</span></td>
                  <td>
                    <div className="ad-row">
                      <Link className="ad-btn small" href={`/social-automation/rules/${r.id}`}>Edit</Link>
                      <form action={ruleOpAction} className="inline">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="toggle" />
                        <button className="ad-btn small" type="submit">{r.enabled ? 'Turn off' : 'Turn on'}</button>
                      </form>
                      <form action={ruleOpAction} className="inline">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="op" value="delete" />
                        <button className="ad-btn small danger" type="submit">Delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Frame>
  );
}
