import { NotificationPreferencesManager } from '@/components/tenant/notification-preferences-manager';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsNotificationsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="notifications"
      title="Notification Preferences"
      subtitle="Notification preference controls belong in settings, while inbox and delivery remain owned by the notifications module."
    >
      <NotificationPreferencesManager />
    </TenantSettingsWorkspace>
  );
}
