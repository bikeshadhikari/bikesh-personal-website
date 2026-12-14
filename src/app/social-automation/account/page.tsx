import Frame from '../Frame';
import { PasswordForm } from '../Forms';
import { requireAutomationUser } from '@/lib/automation-auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Account' };

export default async function AutomationAccount() {
  const user = await requireAutomationUser();
  return (
    <Frame user={user} current="/social-automation/account">
      <div className="ad-head"><div><h1>Account</h1><p>Signed in as {user.email}. This account is separate from the website dashboard.</p></div></div>
      <div className="ad-card" style={{ maxWidth: 480 }}><h2>Change password</h2><PasswordForm /></div>
    </Frame>
  );
}
