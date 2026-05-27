import { EssAnnouncementsWorkspace } from '@/components/ess/ess-announcements-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listEssAnnouncements } from '@/modules/announcements';

type RouteParams = {
  params: Promise<{
    announcementId: string;
  }>;
};

export default async function EssAnnouncementDetailPage({ params }: RouteParams) {
  const session = assertTenantSession(await getCurrentServerSession());
  const { announcementId } = await params;
  const initialData = await listEssAnnouncements(
    {
      tenantId: session.tenantId,
      page: 1,
      pageSize: 25
    },
    session
  );

  return (
    <EssAnnouncementsWorkspace
      initialData={initialData}
      initialAnnouncementId={announcementId}
    />
  );
}
