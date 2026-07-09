import { MembershipManager } from '@/components/tenant/membership-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listMembershipsWithModuleRoles,
  listModuleRoleRegistry
} from '@/modules/module-access';

export default async function TenantUsersPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [initialMemberships, moduleRoleRegistry] = await Promise.all([
    listMembershipsWithModuleRoles(session.tenantId, session),
    listModuleRoleRegistry()
  ]);

  return (
    <MembershipManager
      initialMemberships={initialMemberships.memberships}
      initialModuleRoleRegistry={moduleRoleRegistry}
    />
  );
}
