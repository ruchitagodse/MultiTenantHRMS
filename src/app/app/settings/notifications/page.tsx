import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsNotificationsPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="notifications"
      title="Notification Preferences"
      subtitle="Notification preference controls belong in settings, while inbox and delivery remain owned by the notifications module."
    >
      <SettingsPlaceholder
        moduleLabel="Notification preferences"
        title="Preference toggles will be added after the upstream settings foundation is complete"
        description="This route will eventually manage tenant and user-facing notification preference toggles without taking over inbox or delivery logic."
        nextStep="Lock `05_SSOT_notification-preferences.md`, then implement settings-facing toggle persistence aligned with the notifications module."
      />
    </TenantSettingsWorkspace>
  );
}
