import Frame from '../../Frame';
import { RuleForm } from '../../Forms';
import { requireAutomationUser } from '@/lib/automation-auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New rule' };

export default async function NewRule({ searchParams }: { searchParams: Promise<{ platform?: string }> }) {
  const user = await requireAutomationUser();
  const { platform } = await searchParams;
  return (
    <Frame user={user} current="/social-automation/rules">
      <div className="ad-head"><div><h1>New rule</h1><p>When a comment contains a keyword, reply and/or DM.</p></div></div>
      <RuleForm initial={{
        name: '', platform: ['instagram', 'facebook', 'youtube', 'tiktok'].includes(platform ?? '') ? platform! : 'instagram',
        post_url: '', keywords: '', dm_text: '', public_reply: '', sort_order: '10', enabled: true,
      }} />
    </Frame>
  );
}
