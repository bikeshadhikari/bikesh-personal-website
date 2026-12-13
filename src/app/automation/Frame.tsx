import Link from 'next/link';
import { signOutAction } from './actions';
import type { AutomationUser } from '@/lib/automation-auth';

const TABS: [string, string][] = [
  ['/automation', 'Overview'],
  ['/automation/rules', 'Rules'],
  ['/automation/log', 'Activity log'],
  ['/automation/connections', 'Connections'],
  ['/automation/account', 'Account'],
];

export function Brand() {
  return (
    <Link href="/automation" className="ad-brand">
      <span className="ad-mark" aria-hidden>↩</span>
      <span>Comment Automation<small>Simplified Tech by Bikesh</small></span>
    </Link>
  );
}

/** Top bar, tabs and page frame for every signed-in automation page. */
export default function Frame({ user, current, children }: { user: AutomationUser; current: string; children: React.ReactNode }) {
  return (
    <>
      <header className="ad-top">
        <div className="ad-top-in">
          <Brand />
          <div className="ad-user">
            <span>{user.name || user.email}</span>
            <form action={signOutAction} className="inline"><button className="ad-btn small" type="submit">Sign out</button></form>
          </div>
        </div>
        <nav className="ad-tabs" aria-label="Automation">
          {TABS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={current === href ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
      </header>
      <main className="ad-main">{children}</main>
    </>
  );
}
