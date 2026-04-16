import { JobTitleManager } from '@/components/tenant/job-title-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsJobTitlesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="job-titles"
      title="Job Titles"
      subtitle="Manage reusable designation catalogs here first, then reconnect employees to catalog-backed titles in the next follow-up slice."
      showSectionIntro={false}
    >
      <JobTitleManager />
    </TenantSettingsWorkspace>
  );
}
