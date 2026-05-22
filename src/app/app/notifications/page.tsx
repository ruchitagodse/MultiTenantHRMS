import { NotificationsWorkspace } from '@/components/shared/notifications-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listNotificationsForRecipient } from '@/modules/notifications';

export default async function TenantNotificationsPage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const initialData = await listNotificationsForRecipient(
    {
      tenantId: session.tenantId,
      status: 'all',
      page: 1,
      pageSize: 10
    },
    session
  );

  return <NotificationsWorkspace initialData={initialData} />;
}
