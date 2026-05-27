import { AnnouncementsAdminWorkspace } from '@/components/tenant/announcements-admin-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listAnnouncements } from '@/modules/announcements';

export default async function TenantAnnouncementsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await listAnnouncements(
    {
      tenantId: session.tenantId,
      page: 1,
      pageSize: 25
    },
    session
  );

  return <AnnouncementsAdminWorkspace initialData={initialData} />;
}
