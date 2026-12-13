import { notFound } from 'next/navigation';
import Frame from '../../Frame';
import { RuleForm } from '../../Forms';
import { requireAutomationUser } from '@/lib/automation-auth';
import { sql } from '@/lib/db';
import { ensureSchema } from '@/lib/schema';
import type { SocialRule } from '@/lib/social';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit rule' };

export default async function EditRule({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAutomationUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  await ensureSchema();
  const [rule] = await sql<SocialRule[]>`SELECT * FROM social_rules WHERE id = ${id}`;
  if (!rule) notFound();
  return (
    <Frame user={user} current="/social-automation/rules">
      <div className="ad-head"><div><h1>Edit rule</h1><p>{rule.name}</p></div></div>
      <RuleForm id={rule.id} initial={{
        name: rule.name, platform: rule.platform, post_url: rule.post_url ?? '', keywords: rule.keywords,
        dm_text: rule.dm_text ?? '', public_reply: rule.public_reply ?? '', sort_order: String(rule.sort_order), enabled: rule.enabled,
      }} />
    </Frame>
  );
}
