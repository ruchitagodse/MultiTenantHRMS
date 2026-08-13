import { MembershipManager } from '@/components/tenant/membership-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import {
  listEmployeeAccess
} from '@/modules/memberships-users';

export default async function TenantUsersPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const query = (await searchParams) ?? {};
  const initialAccess = await listEmployeeAccess(session.tenantId, session, {
    search: typeof query.search === 'string' ? query.search : '',
    status: typeof query.status === 'string' ? query.status as 'all' | 'no_access' : 'active',
    role: typeof query.role === 'string' ? query.role as 'all' | 'employee' | 'tenant_admin' : 'all',
    page: Number(typeof query.page === 'string' ? query.page : 1),
    pageSize: Number(typeof query.pageSize === 'string' ? query.pageSize : 10)
  });
  return (
    <MembershipManager initialRows={initialAccess.rows} initialPagination={initialAccess.pagination} initialSummary={initialAccess.summary} />
  );
}
