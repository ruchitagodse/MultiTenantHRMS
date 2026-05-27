import { EssAnnouncementsWorkspace } from '@/components/ess/ess-announcements-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEssAnnouncements } from '@/modules/announcements';

export default async function EssAnnouncementsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await listEssAnnouncements(
    {
      tenantId: session.tenantId,
      page: 1,
      pageSize: 25
    },
    session
  );

  return <EssAnnouncementsWorkspace initialData={initialData} />;
}
