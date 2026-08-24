import { WorkspaceClients } from '@/components/workspaces/workspace-client-list';
import { getWorkspaceClientPageView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import type { WorkspaceClientListOptions } from '@/modules/workspaces';

const parsePositiveInteger = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

const parseStatus = (value: string | undefined): NonNullable<WorkspaceClientListOptions['status']> =>
  value === 'active' || value === 'inactive' || value === 'archived'
    ? value
    : 'all';

const parseClientType = (value: string | undefined): NonNullable<WorkspaceClientListOptions['clientType']> => value === 'prospect' || value === 'customer' ? value : 'all';

const parseHasActiveProjects = (value: string | undefined): NonNullable<WorkspaceClientListOptions['hasActiveProjects']> =>
  value === 'yes' || value === 'no' ? value : 'all';

const parseUpdatedWithin = (value: string | undefined): NonNullable<WorkspaceClientListOptions['updatedWithin']> =>
  value === '7d' || value === '30d' || value === '90d' ? value : 'all';

const parseKpi = (value: string | undefined): NonNullable<WorkspaceClientListOptions['kpi']> =>
  value === 'customer' || value === 'prospect' || value === 'active_customer' ? value : 'all';

const parseSort = (value: string | undefined): NonNullable<WorkspaceClientListOptions['sort']> =>
  value === 'name_desc' || value === 'updated_desc' || value === 'updated_asc' ? value : 'name_asc';

export default async function WorkspaceClientsPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = assertTenantSession(await getCurrentServerSession());
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === 'string' ? query[key] : undefined;
  const filters = {
    search: value('search')?.trim() ?? '',
    status: parseStatus(value('status')),
    clientType: parseClientType(value('clientType')),
    hasActiveProjects: parseHasActiveProjects(value('hasActiveProjects')),
    updatedWithin: parseUpdatedWithin(value('updatedWithin')),
    kpi: parseKpi(value('kpi')),
    sort: parseSort(value('sort')),
    pageSize: parsePositiveInteger(value('pageSize'), 25)
  };
  const response = await getWorkspaceClientPageView(session, {
    ...filters,
    page: parsePositiveInteger(value('page'), 1)
  });

  return <WorkspaceClients response={response} filters={filters} initialAddOpen={value('drawer') === 'add'} canEdit={session.role === 'tenant_admin'} />;
}
