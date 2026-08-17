import { AttendanceAuditWorkspace } from '@/components/attendance/attendance-audit-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { countTenantAttendanceAuditEvents, listTenantAttendanceAuditEvents } from '@/modules/attendance';
import { getTenantSettings } from '@/modules/tenant-settings';
import { normalizeDisplayDateFormat, normalizeDisplayTimeFormat } from '@/shared/config/date-display';

type TenantAttendanceAuditPageProps = {
  searchParams?: Promise<{
    fromDate?: string;
    toDate?: string;
    action?: string;
    employeeSearch?: string;
    actorSearch?: string;
    entityType?: string;
    page?: string;
    pageSize?: string;
  }>;
};

const parsePositiveInteger = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizePageSize = (value: string | undefined) => {
  const parsed = parsePositiveInteger(value, 25);
  return [10, 25, 50].includes(parsed) ? parsed : 25;
};

export default async function TenantAttendanceAuditPage({
  searchParams
}: TenantAttendanceAuditPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const page = parsePositiveInteger(params.page, 1);
  const pageSize = normalizePageSize(params.pageSize);
  const filterParams = {
    fromDate: params.fromDate,
    toDate: params.toDate,
    action: params.action,
    employeeSearch: params.employeeSearch,
    actorSearch: params.actorSearch,
    entityType: params.entityType
  };
  const [totalCount, settings] = await Promise.all([
    countTenantAttendanceAuditEvents(session, filterParams),
    getTenantSettings(session.tenantId, session)
  ]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const events = await listTenantAttendanceAuditEvents(session, {
    ...filterParams,
    limit: pageSize,
    offset: (safePage - 1) * pageSize
  });

  return (
    <AttendanceAuditWorkspace
      events={events}
      pagination={{
        page: safePage,
        pageSize,
        totalCount,
        totalPages
      }}
      filters={{
        fromDate: params.fromDate ?? null,
        toDate: params.toDate ?? null,
        action: params.action ?? null,
        employeeSearch: params.employeeSearch ?? null,
        actorSearch: params.actorSearch ?? null,
        entityType: params.entityType ?? null
      }}
      timezone={settings.defaultTimezone}
      dateDisplaySettings={{
        dateFormat: normalizeDisplayDateFormat(settings.dateFormat),
        timeFormat: normalizeDisplayTimeFormat(settings.timeFormat)
      }}
    />
  );
}
