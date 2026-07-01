import { redirect } from 'next/navigation';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

type HelpdeskRouteBridgePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const buildRedirectPath = (
  basePath: '/app/helpdesk' | '/ess/helpdesk',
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

export default async function HelpdeskRouteBridgePage({
  searchParams
}: HelpdeskRouteBridgePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};

  if (session.role === 'tenant_admin') {
    redirect(buildRedirectPath('/app/helpdesk', params));
  }

  redirect(buildRedirectPath('/ess/helpdesk', params));
}
