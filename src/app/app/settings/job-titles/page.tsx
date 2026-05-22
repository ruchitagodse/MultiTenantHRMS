import { JobTitleManager } from '@/components/tenant/job-title-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listJobTitles } from '@/modules/job-titles';

export default async function TenantSettingsJobTitlesPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialJobTitles = await listJobTitles(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="job-titles"
      title="Job Titles"
      subtitle="Manage reusable job titles for your tenant."
      showSectionIntro={false}
    >
      <JobTitleManager initialJobTitles={initialJobTitles} />
    </TenantSettingsWorkspace>
  );
}
