import { EssDashboard } from '@/components/ess/ess-dashboard';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssDashboardData } from '@/modules/ess-portal';
import { getTenantSettings } from '@/modules/tenant-settings';
<<<<<<< Updated upstream
import {
  normalizeDisplayDateFormat,
  normalizeDisplayTimeFormat
} from '@/shared/config/date-display';
=======
import { normalizeDisplayDateFormat, normalizeDisplayTimeFormat } from '@/shared/config/date-display';
>>>>>>> Stashed changes

export default async function EssHomePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const [data, settings] = await Promise.all([
    getEssDashboardData(session),
    getTenantSettings(session.tenantId, session)
  ]);
  const initialNowIso = new Date().toISOString();

  return (
    <EssDashboard
      data={data}
      initialNowIso={initialNowIso}
      dateDisplaySettings={{
        dateFormat: normalizeDisplayDateFormat(settings.dateFormat),
        timeFormat: normalizeDisplayTimeFormat(settings.timeFormat)
      }}
    />
  );
}
