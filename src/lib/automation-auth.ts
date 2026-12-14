import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { sql } from './db';
import { ensureSchema } from './schema';
import { lockoutMinutes } from './auth';

/*
 * Sign-in for the comment automation dashboard (/social-automation). It is kept apart
 * from the website dashboard: its own accounts, its own cookie, and a signing
 * key derived separately, so a website session never opens it (and the other
 * way round).
 */

export type AutomationUser = { id: number; name: string; email: string };

const COOKIE = 'automation_session';
const MAX_AGE = 60 * 60 * 24 * 14;

function key(): Uint8Array {
  const base = process.env.AUTH_SECRET;
  if (!base || base.length < 16) throw new Error('AUTH_SECRET is missing or too short.');
  return createHash('sha256').update(`${base}:automation-dashboard`).digest();
}

export async function currentAutomationUser(): Promise<AutomationUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { audience: 'automation' });
    return { id: Number(payload.sub), name: String(payload.name ?? ''), email: String(payload.email ?? '') };
  } catch {
    return null;
  }
}

/** For pages and actions: the signed-in automation user, or off to the sign-in page. */
export async function requireAutomationUser(): Promise<AutomationUser> {
  const user = await currentAutomationUser();
  if (!user) redirect('/social-automation/login');
  return user;
}

async function startSession(user: AutomationUser) {
  const token = await new SignJWT({ name: user.name, email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setAudience('automation')
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: MAX_AGE, path: '/',
  });
}

export async function endAutomationSession() {
  (await cookies()).delete(COOKIE);
}

async function clientId(): Promise<string> {
  const h = await headers();
  return `automation:${(h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'}`;
}

export async function automationAccountCount(): Promise<number> {
  await ensureSchema();
  const rows = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM automation_users`;
  return rows[0]?.n ?? 0;
}

/** The code needed to create an account: AUTOMATION_SIGNUP_CODE, else SETUP_SECRET. */
export function signupCode(): string {
  return (process.env.AUTOMATION_SIGNUP_CODE ?? '').trim() || (process.env.SETUP_SECRET ?? '').trim();
}

function sameText(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest();
  const y = createHash('sha256').update(b).digest();
  return timingSafeEqual(x, y);
}

export type AuthResult = { ok: false; message: string } | null;

export async function signInAutomation(email: string, password: string): Promise<AuthResult> {
  await ensureSchema();
  const id = await clientId();
  const locked = await lockoutMinutes(id);
  if (locked > 0) return { ok: false, message: `Too many failed attempts. Try again in ${locked} minute${locked > 1 ? 's' : ''}.` };
  const rows = await sql<{ id: number; name: string; email: string; password_hash: string }[]>`
    SELECT id, name, email, password_hash FROM automation_users WHERE email = ${email.trim().toLowerCase()} LIMIT 1`;
  const record = rows[0];
  const ok = record ? await bcrypt.compare(password, record.password_hash) : false;
  if (!record || !ok) {
    await sql`INSERT INTO login_attempts (identifier) VALUES (${id})`;
    return { ok: false, message: 'That email and password combination did not work.' };
  }
  await sql`DELETE FROM login_attempts WHERE identifier = ${id}`;
  await sql`UPDATE automation_users SET last_login_at = NOW() WHERE id = ${record.id}`;
  await startSession({ id: record.id, name: record.name, email: record.email });
  return null;
}

export async function signUpAutomation(input: { name: string; email: string; password: string; code: string }): Promise<AuthResult> {
  await ensureSchema();
  const expected = signupCode();
  if (!expected) return { ok: false, message: 'Sign-up is closed: add AUTOMATION_SIGNUP_CODE in Vercel first.' };
  const id = await clientId();
  const locked = await lockoutMinutes(id);
  if (locked > 0) return { ok: false, message: `Too many failed attempts. Try again in ${locked} minutes.` };
  if (!sameText(input.code.trim(), expected)) {
    await sql`INSERT INTO login_attempts (identifier) VALUES (${id})`;
    return { ok: false, message: 'The sign-up code is not right.' };
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: 'Enter a valid email address.' };
  if (input.password.length < 10) return { ok: false, message: 'Use a password of at least 10 characters.' };
  const hash = await bcrypt.hash(input.password, 10);
  const rows = await sql<{ id: number }[]>`
    INSERT INTO automation_users (name, email, password_hash) VALUES (${input.name.trim().slice(0, 120) || 'Admin'}, ${email}, ${hash})
    ON CONFLICT (email) DO NOTHING RETURNING id`;
  if (!rows[0]) return { ok: false, message: 'An account with this email already exists. Sign in instead.' };
  await startSession({ id: rows[0].id, name: input.name.trim() || 'Admin', email });
  return null;
}

export async function changeAutomationPassword(userId: number, current: string, next: string): Promise<AuthResult> {
  const rows = await sql<{ password_hash: string }[]>`SELECT password_hash FROM automation_users WHERE id = ${userId}`;
  if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) return { ok: false, message: 'The current password is not right.' };
  if (next.length < 10) return { ok: false, message: 'Use a new password of at least 10 characters.' };
  await sql`UPDATE automation_users SET password_hash = ${await bcrypt.hash(next, 10)} WHERE id = ${userId}`;
  return null;
}
