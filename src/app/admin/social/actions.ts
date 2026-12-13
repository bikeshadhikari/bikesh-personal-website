'use server';

import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { saveSettings } from '@/lib/settings';
import { pollAll } from '@/lib/social-poll';

async function requireAdmin() {
  const user = await currentUser();
  if (user?.role !== 'admin') throw new Error('Administrators only.');
}

export async function checkNowAction(): Promise<void> {
  await requireAdmin();
  const result = await pollAll();
  await saveSettings({ social_last_check: JSON.stringify({ at: new Date().toISOString(), result }) }, 'social');
  redirect('/admin/social?checked=1');
}

export async function disconnectYouTubeAction(): Promise<void> {
  await requireAdmin();
  await saveSettings({ yt_refresh_token: '', yt_status: 'Disconnected.' }, 'social');
  redirect('/admin/social');
}
