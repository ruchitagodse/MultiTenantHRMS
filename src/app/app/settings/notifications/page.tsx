import { NotificationPreferencesManager } from '@/components/tenant/notification-preferences-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listNotificationPreferences } from '@/modules/notification-preferences';
import { getTenantHireNotificationSettings } from '@/modules/tenant-settings';

export default async function TenantSettingsNotificationsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialPreferences, initialHireSettings] = await Promise.all([
    listNotificationPreferences(session.tenantId, session),
    getTenantHireNotificationSettings(session.tenantId, session)
  ]);

  return (
    <TenantSettingsWorkspace
      currentKey="notifications"
      title="Notification Preferences"
      subtitle="Notification preference controls belong in settings, while inbox, asset lifecycle delivery, and realtime fanout remain owned by the notifications module."
    >
      <NotificationPreferencesManager
        initialPreferences={initialPreferences}
        initialHireSettings={initialHireSettings}
      />
    </TenantSettingsWorkspace>
  );
}
