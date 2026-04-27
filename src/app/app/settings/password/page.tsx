import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsPasswordPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="password"
      title="Password"
      subtitle="Password management will be exposed carefully because it is conditional on the active authentication method."
    >
      <SettingsPlaceholder
        moduleLabel="Account password"
        title="Password settings are planned under auth-session rules"
        description="This route will support password-capable users only. Provider-only users will receive safe messaging instead of an invalid password form."
        nextStep="Implement password settings only after the auth-session SSOT explicitly covers conditional password support and provider-only fallbacks."
      />
    </TenantSettingsWorkspace>
  );
}
