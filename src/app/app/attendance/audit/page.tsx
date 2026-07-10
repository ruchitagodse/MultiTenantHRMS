import { AttendanceAuditWorkspace } from '@/components/attendance/attendance-audit-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { listTenantAttendanceAuditEvents } from '@/modules/attendance';
import { getTenantSettings } from '@/modules/tenant-settings';
import { normalizeDisplayDateFormat, normalizeDisplayTimeFormat } from '@/shared/config/date-display';

type TenantAttendanceAuditPageProps = {
  searchParams?: Promise<{
    fromDate?: string;
    toDate?: string;
    action?: string;
  }>;
};

export default async function TenantAttendanceAuditPage({
  searchParams
}: TenantAttendanceAuditPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const [events, settings] = await Promise.all([
    listTenantAttendanceAuditEvents(session, {
      fromDate: params.fromDate,
      toDate: params.toDate,
      action: params.action
    }),
    getTenantSettings(session.tenantId, session)
  ]);

  return (
    <AttendanceAuditWorkspace
      events={events}
      filters={{
        fromDate: params.fromDate ?? null,
        toDate: params.toDate ?? null,
        action: params.action ?? null
      }}
      timezone={settings.defaultTimezone}
      dateDisplaySettings={{
        dateFormat: normalizeDisplayDateFormat(settings.dateFormat),
        timeFormat: normalizeDisplayTimeFormat(settings.timeFormat)
      }}
    />
  );
}
