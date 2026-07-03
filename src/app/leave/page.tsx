import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssPortalContext } from '@/modules/ess-portal';

type LeaveRouteBridgePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const buildRedirectPath = (
  basePath: '/app/leave' | '/ess/approvals' | '/ess/leave',
  params: Record<string, string | string[] | undefined>
) => {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        query.append(key, item);
      });
      return;
    }

    if (value !== undefined) {
      query.set(key, value);
    }
  });

  const queryString = query.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
};

export default async function LeaveRouteBridgePage({
  searchParams
}: LeaveRouteBridgePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};

  if (session.role === 'tenant_admin') {
    redirect(buildRedirectPath('/app/leave', params));
  }

  if (params.view === 'approvals') {
    const context = await getEssPortalContext(session);

    if (context.isManager) {
      redirect(buildRedirectPath('/ess/approvals', params));
    }
  }

  redirect(buildRedirectPath('/ess/leave', params));
}
