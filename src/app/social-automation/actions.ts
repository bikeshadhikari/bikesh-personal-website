'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/schema';
import { saveSettings } from '@/lib/settings';
import { pollAll } from '@/lib/social-poll';
import { PLATFORM_NAMES, type Platform } from '@/lib/social';
import {
  changeAutomationPassword, endAutomationSession, requireAutomationUser, signInAutomation, signUpAutomation,
  type AuthResult,
} from '@/lib/automation-auth';

const str = (f: FormData, k: string) => String(f.get(k) ?? '');

/* ---------- Accounts ---------- */

export async function signInAction(_prev: AuthResult, form: FormData): Promise<AuthResult> {
  const problem = await signInAutomation(str(form, 'email'), str(form, 'password'));
  if (problem) return problem;
  redirect('/social-automation');
}

export async function signUpAction(_prev: AuthResult, form: FormData): Promise<AuthResult> {
  const problem = await signUpAutomation({
    name: str(form, 'name'), email: str(form, 'email'), password: str(form, 'password'), code: str(form, 'code'),
  });
  if (problem) return problem;
  redirect('/social-automation/connections');
}

export async function signOutAction(): Promise<void> {
  await endAutomationSession();
  redirect('/social-automation/login');
}

export type FormResult = { ok: boolean; message: string } | null;

export async function passwordAction(_prev: FormResult, form: FormData): Promise<FormResult> {
  const user = await requireAutomationUser();
  if (str(form, 'next') !== str(form, 'confirm')) return { ok: false, message: 'The two new passwords are different.' };
  const problem = await changeAutomationPassword(user.id, str(form, 'current'), str(form, 'next'));
  return problem ?? { ok: true, message: 'Password changed.' };
}

/* ---------- Rules ---------- */

export type RuleValues = {
  name: string; platform: string; post_url: string; keywords: string;
  dm_text: string; public_reply: string; sort_order: string; enabled: boolean;
};
export type RuleResult = { ok: false; message: string; values: RuleValues } | null;

export async function saveRuleAction(_prev: RuleResult, form: FormData): Promise<RuleResult> {
  await requireAutomationUser();
  await ensureSchema();
  const id = Number(str(form, 'id'));
  const values: RuleValues = {
    name: str(form, 'name').trim(), platform: str(form, 'platform'), post_url: str(form, 'post_url').trim(),
    keywords: str(form, 'keywords').trim(), dm_text: str(form, 'dm_text').trim(), public_reply: str(form, 'public_reply').trim(),
    sort_order: str(form, 'sort_order') || '10', enabled: form.get('enabled') === 'on',
  };
  const fail = (message: string): RuleResult => ({ ok: false, message, values });
  if (!(values.platform in PLATFORM_NAMES)) return fail('Choose a platform.');
  if (!values.name) return fail('Give the rule a name.');
  if (!values.keywords) return fail('Add at least one keyword.');
  if (values.post_url && !/^https?:\/\//i.test(values.post_url)) return fail('The post link should start with https://');
  const hasDm = values.platform === 'instagram' || values.platform === 'facebook';
  if (!values.public_reply && !(hasDm && values.dm_text)) {
    return fail(hasDm ? 'Write a DM, a public reply, or both.' : `${PLATFORM_NAMES[values.platform as Platform]} has no DMs: write the public reply.`);
  }
  const order = Number.isFinite(Number(values.sort_order)) ? Math.round(Number(values.sort_order)) : 10;
  const dm = hasDm ? values.dm_text : '';
  if (Number.isInteger(id) && id > 0) {
    await sql`UPDATE social_rules SET name = ${values.name}, platform = ${values.platform}, post_url = ${values.post_url},
      keywords = ${values.keywords}, dm_text = ${dm}, public_reply = ${values.public_reply},
      sort_order = ${order}, enabled = ${values.enabled} WHERE id = ${id}`;
  } else {
    await sql`INSERT INTO social_rules (name, platform, post_url, keywords, dm_text, public_reply, sort_order, enabled)
      VALUES (${values.name}, ${values.platform}, ${values.post_url}, ${values.keywords}, ${dm}, ${values.public_reply}, ${order}, ${values.enabled})`;
  }
  revalidatePath('/social-automation/rules');
  redirect('/social-automation/rules?saved=1');
}

export async function ruleOpAction(form: FormData): Promise<void> {
  await requireAutomationUser();
  const id = Number(str(form, 'id'));
  if (!Number.isInteger(id) || id <= 0) return;
  const op = str(form, 'op');
  if (op === 'toggle') await sql`UPDATE social_rules SET enabled = NOT enabled WHERE id = ${id}`;
  if (op === 'delete') await sql`DELETE FROM social_rules WHERE id = ${id}`;
  revalidatePath('/social-automation/rules');
  revalidatePath('/social-automation');
}

/* ---------- Connections ---------- */

export async function checkNowAction(): Promise<void> {
  await requireAutomationUser();
  const result = await pollAll();
  await saveSettings({ social_last_check: JSON.stringify({ at: new Date().toISOString(), result }) }, 'social');
  redirect('/social-automation?checked=1');
}

export async function disconnectYouTubeAction(): Promise<void> {
  await requireAutomationUser();
  await saveSettings({ yt_refresh_token: '', yt_status: 'Disconnected.' }, 'social');
  redirect('/social-automation/connections');
}
