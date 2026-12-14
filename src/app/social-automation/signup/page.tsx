import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Brand } from '../Frame';
import { SignUpForm } from '../Forms';
import { currentAutomationUser, signupCode } from '@/lib/automation-auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create account' };

export default async function AutomationSignup() {
  if (await currentAutomationUser()) redirect('/social-automation');
  return (
    <div className="ad-auth">
      <div className="ad-card">
        <Brand />
        <h1>Create account</h1>
        <p className="ad-muted">Separate from the website dashboard: this account only opens Social Media Automation.</p>
        {signupCode()
          ? <SignUpForm />
          : <p className="ad-alert error">Sign-up is closed. Add <code>AUTOMATION_SIGNUP_CODE</code> (any long secret) in Vercel → Settings → Environment Variables, redeploy, then come back.</p>}
        <p className="ad-muted" style={{ marginTop: '1rem' }}>Already have an account? <Link href="/social-automation/login">Sign in</Link></p>
      </div>
    </div>
  );
}
