import { EssProfileManager } from '@/components/ess/ess-profile-manager';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssProfileData } from '@/modules/ess-portal';

export default async function EssProfilePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await getEssProfileData(session);

  return <EssProfileManager initialData={data} />;
}
