import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsJobTitlesPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="job-titles"
      title="Job Titles"
      subtitle="Reusable designation catalogs are planned before employee records begin consuming them as first-class settings data."
    >
      <SettingsPlaceholder
        moduleLabel="Job titles module"
        title="Reusable tenant job-title catalogs are staged next"
        description="This route will become the list-and-drawer management surface for job titles, employee counts, and active/inactive title state."
        nextStep="Lock `05_SSOT_job-titles.md`, then implement tenant-scoped list, add, edit, and archive flows."
      />
    </TenantSettingsWorkspace>
  );
}
