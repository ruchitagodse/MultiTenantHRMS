import { WorkspaceDashboard } from '@/components/workspaces/workspace-ui';
import { getWorkspaceDashboardView } from '@/modules/workspaces';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';

const parseActivityAction = (value: string | undefined) =>
  value === 'created' || value === 'updated' ? value : undefined;

const parseProjectStatus = (value: string | undefined) =>
  value === 'planned' || value === 'active' || value === 'completed' || value === 'on_hold' ? value : 'all';

export default async function WorkspacesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = assertTenantSession(await getCurrentServerSession());
  const query = await searchParams;
  const value = (key: string) => typeof query[key] === 'string' ? query[key] : undefined;
  const activityPage = Math.max(1, Number(value('activityPage')) || 1);
  return <WorkspaceDashboard response={await getWorkspaceDashboardView(session, { activityPage, activityAction: parseActivityAction(value('activityAction')), projectStatus: parseProjectStatus(value('projectStatus')) })} />;
}
