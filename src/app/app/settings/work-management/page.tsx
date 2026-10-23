import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { WorkManagementSettings } from '@/components/tenant/work-management-settings';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantSettings } from '@/modules/tenant-settings';

export default async function TenantSettingsWorkManagementPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const settings = await getTenantSettings(session.tenantId, session);

  return (
    <TenantSettingsWorkspace
      currentKey="work-management"
      title="Work Management"
      subtitle="Configure whether employees can edit their time logs and, if restricted, for how long."
      showSectionIntro={false}
    >
      <WorkManagementSettings
        initialSettings={{
          timeLogEditRestrictionEnabled: settings.timeLogEditRestrictionEnabled,
          timeLogEditWindowDays: settings.timeLogEditWindowDays,
        }}
        timeZone={settings.defaultTimezone}
      />
    </TenantSettingsWorkspace>
  );
}
