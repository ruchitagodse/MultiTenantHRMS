import { EssHolidaysWorkspace } from '@/components/ess/ess-holidays-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssHolidayPageData } from '@/modules/ess-portal';

export default async function EssHolidaysPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await getEssHolidayPageData(session);

  return <EssHolidaysWorkspace data={data} />;
}
