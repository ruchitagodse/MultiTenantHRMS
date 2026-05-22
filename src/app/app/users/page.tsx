import { MembershipManager } from '@/components/tenant/membership-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listMemberships } from '@/modules/memberships-users';

export default async function TenantUsersPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialMemberships = await listMemberships(session.tenantId, session);

  return <MembershipManager initialMemberships={initialMemberships} />;
}
