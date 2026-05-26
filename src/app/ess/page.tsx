import { EssDashboard } from '@/components/ess/ess-dashboard';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssDashboardData } from '@/modules/ess-portal';

export default async function EssHomePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await getEssDashboardData(session);
  const initialNowIso = new Date().toISOString();

  return <EssDashboard data={data} initialNowIso={initialNowIso} />;
}
