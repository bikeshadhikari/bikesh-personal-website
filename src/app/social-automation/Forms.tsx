'use client';

import { useActionState, useState } from 'react';
import {
  passwordAction, saveRuleAction, signInAction, signUpAction,
  type FormResult, type RuleResult, type RuleValues,
} from './actions';
import type { AuthResult } from '@/lib/automation-auth';

function Alert({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return <p className={`ad-alert ${state.ok ? 'success' : 'error'}`} role="status">{state.message}</p>;
}

export function SignInForm() {
  const [state, action, pending] = useActionState<AuthResult, FormData>(signInAction, null);
  return (
    <form action={action}>
      <Alert state={state} />
      <div className="ad-field"><label htmlFor="e">Email</label><input id="e" name="email" type="email" required autoComplete="username" autoFocus /></div>
      <div className="ad-field"><label htmlFor="p">Password</label><input id="p" name="password" type="password" required autoComplete="current-password" /></div>
      <button className="ad-btn primary" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = useActionState<AuthResult, FormData>(signUpAction, null);
  return (
    <form action={action}>
      <Alert state={state} />
      <div className="ad-field"><label htmlFor="n">Your name</label><input id="n" name="name" autoComplete="name" /></div>
      <div className="ad-field"><label htmlFor="e">Email</label><input id="e" name="email" type="email" required autoComplete="username" /></div>
      <div className="ad-field"><label htmlFor="p">Password</label><input id="p" name="password" type="password" required minLength={10} autoComplete="new-password" />
        <p className="hint">At least 10 characters. Not your Facebook or Instagram password.</p></div>
      <div className="ad-field"><label htmlFor="c">Sign-up code</label><input id="c" name="code" type="password" required autoComplete="off" />
        <p className="hint">The value of AUTOMATION_SIGNUP_CODE in Vercel, so only you can create accounts.</p></div>
      <button className="ad-btn primary" type="submit" disabled={pending}>{pending ? 'Creating…' : 'Create account'}</button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormResult, FormData>(passwordAction, null);
  return (
    <form action={action}>
      <Alert state={state} />
      <div className="ad-field"><label htmlFor="cur">Current password</label><input id="cur" name="current" type="password" required autoComplete="current-password" /></div>
      <div className="ad-field"><label htmlFor="nx">New password</label><input id="nx" name="next" type="password" required minLength={10} autoComplete="new-password" /></div>
      <div className="ad-field"><label htmlFor="cf">New password again</label><input id="cf" name="confirm" type="password" required minLength={10} autoComplete="new-password" /></div>
      <button className="ad-btn primary" type="submit" disabled={pending}>Change password</button>
    </form>
  );
}

const PLATFORMS: [string, string][] = [
  ['instagram', 'Instagram'], ['facebook', 'Facebook Page'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'],
];
const EXAMPLE: Record<string, string> = {
  instagram: 'https://www.instagram.com/reel/ABC123/',
  facebook: 'https://www.facebook.com/yourpage/posts/…',
  youtube: 'https://youtube.com/shorts/… or https://www.youtube.com/watch?v=…',
  tiktok: 'https://www.tiktok.com/@bikesh.adh/video/…',
};

export function RuleForm({ id, initial }: { id?: number; initial: RuleValues }) {
  const [state, action, pending] = useActionState<RuleResult, FormData>(saveRuleAction, null);
  const v = state?.values ?? initial;
  const [platform, setPlatform] = useState(v.platform);
  const hasDm = platform === 'instagram' || platform === 'facebook';
  return (
    // Remount with the returned values after a validation error so nothing typed is lost.
    <form action={action} key={state ? JSON.stringify(state.values) : 'first'} className="ad-card">
      {state && <p className="ad-alert error" role="alert">{state.message}</p>}
      <input type="hidden" name="id" value={id ?? ''} />
      <div className="ad-grid two">
        <div className="ad-field"><label htmlFor="r-name">Rule name</label>
          <input id="r-name" name="name" defaultValue={v.name} required placeholder="AI tools reel – send links" /></div>
        <div className="ad-field"><label htmlFor="r-platform">Platform</label>
          <select id="r-platform" name="platform" defaultValue={v.platform} onChange={(e) => setPlatform(e.target.value)}>
            {PLATFORMS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select></div>
      </div>
      <div className="ad-field"><label htmlFor="r-url">Post link <span className="ad-muted">(empty = every post, now and future)</span></label>
        <input id="r-url" name="post_url" type="url" defaultValue={v.post_url} placeholder={EXAMPLE[platform] ?? ''} /></div>
      <div className="ad-field"><label htmlFor="r-kw">Keywords</label>
        <textarea id="r-kw" name="keywords" rows={2} defaultValue={v.keywords} required placeholder="link, AI, prompt, लिङ्क" />
        <p className="hint">Comma separated. Any capitalisation; matched as a whole word. Nepali and emoji work.</p></div>
      {hasDm ? (
        <div className="ad-field"><label htmlFor="r-dm">DM to send</label>
          <textarea id="r-dm" name="dm_text" rows={5} defaultValue={v.dm_text} placeholder="Hi {username}! Here is the link: https://…" />
          <p className="hint">Sent privately (one DM per comment, within 7 days). {'{username}'} becomes their name.</p></div>
      ) : (
        <p className="ad-alert">{platform === 'youtube' ? 'YouTube' : 'TikTok'} has no DMs for comments, so only the public reply is sent.</p>
      )}
      <div className="ad-field"><label htmlFor="r-pub">Public reply under the comment {hasDm && <span className="ad-muted">(optional)</span>}</label>
        <textarea id="r-pub" name="public_reply" rows={2} defaultValue={v.public_reply}
          placeholder={hasDm ? 'Sent you the link in DM 📩 {username}' : 'Link is in the description 👆 {username}'} /></div>
      <div className="ad-grid two">
        <div className="ad-field"><label htmlFor="r-order">Priority</label>
          <input id="r-order" name="sort_order" type="number" defaultValue={v.sort_order} />
          <p className="hint">Lower runs first. Rules for one post always win over all-post rules.</p></div>
        <div className="ad-field"><label className="ad-check"><input type="checkbox" name="enabled" defaultChecked={v.enabled} /> Rule is on</label></div>
      </div>
      <div className="ad-row">
        <button className="ad-btn primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save rule'}</button>
        <a className="ad-btn" href="/social-automation/rules">Cancel</a>
      </div>
    </form>
  );
}
