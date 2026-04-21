import { EssDashboard } from '@/components/ess/ess-dashboard';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssDashboardData } from '@/modules/ess-portal';

export default async function EssHomePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await getEssDashboardData(session);

  return <EssDashboard data={data} />;
}
