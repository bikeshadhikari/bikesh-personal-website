import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Brand } from '../Frame';
import { SignInForm } from '../Forms';
import { automationAccountCount, currentAutomationUser } from '@/lib/automation-auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default async function AutomationLogin() {
  if (await currentAutomationUser()) redirect('/social-automation');
  const accounts = await automationAccountCount();
  return (
    <div className="ad-auth">
      <div className="ad-card">
        <Brand />
        <h1>Sign in</h1>
        <p className="ad-muted">Keyword replies and DMs for Instagram, Facebook, YouTube and TikTok.</p>
        {accounts === 0
          ? <p className="ad-alert">No account yet. <Link href="/social-automation/signup">Create the first one</Link>.</p>
          : <SignInForm />}
        {accounts > 0 && <p className="ad-muted" style={{ marginTop: '1rem' }}>New here? <Link href="/social-automation/signup">Create an account</Link> (needs the sign-up code).</p>}
      </div>
    </div>
  );
}
