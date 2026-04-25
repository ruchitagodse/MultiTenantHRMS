import { JobTitleManager } from '@/components/tenant/job-title-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsJobTitlesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="job-titles"
      title="Job Titles"
      subtitle="Manage reusable job titles for your tenant."
      showSectionIntro={false}
    >
      <JobTitleManager />
    </TenantSettingsWorkspace>
  );
}
