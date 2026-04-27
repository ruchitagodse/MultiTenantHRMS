import { SettingsPlaceholder } from '@/components/tenant/settings-placeholder';
import { TenantSettingsWorkspace } from '@/components/tenant/settings-workspace';

export default function TenantSettingsSubscriptionPage() {
  return (
    <TenantSettingsWorkspace
      currentKey="subscription"
      title="Subscription"
      subtitle="Subscription and billing history belong in the settings workspace, but the billing provider remains intentionally deferred."
    >
      <SettingsPlaceholder
        moduleLabel="Subscription billing"
        title="Plan visibility and billing history are contract-first for now"
        description="This route is reserved for current-plan visibility, billing history, upgrade-plan selection, and checkout UI once the billing module moves into implementation."
        nextStep="Lock `05_SSOT_subscription-billing.md`, then implement tenant-facing plan and history surfaces without binding to a final billing provider too early."
      />
    </TenantSettingsWorkspace>
  );
}
