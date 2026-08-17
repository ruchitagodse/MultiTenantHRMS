import { TenantAttendanceWorkspace } from '@/components/tenant/tenant-attendance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantAttendanceWorkspaceData } from '@/modules/attendance';
import { getTenantSettings } from '@/modules/tenant-settings';
import { normalizeDisplayDateFormat, normalizeDisplayTimeFormat } from '@/shared/config/date-display';

type TenantAttendancePageProps = {
  searchParams?: Promise<{
    fromDate?: string;
    toDate?: string;
    employeeId?: string;
    search?: string;
    department?: string;
    attendanceState?: string;
    workMode?: string;
    page?: string;
    pageSize?: string;
  }>;
};

export default async function TenantAttendancePage({
  searchParams
}: TenantAttendancePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const [data, settings] = await Promise.all([
    getTenantAttendanceWorkspaceData(session, {
      fromDate: params.fromDate,
      toDate: params.toDate,
      search: params.search,
      department: params.department,
      attendanceState: params.attendanceState,
      workMode: params.workMode,
      page: params.page ? Number(params.page) : 1,
      pageSize: params.pageSize ? Number(params.pageSize) : 25
    }),
    getTenantSettings(session.tenantId, session)
  ]);

  return (
    <TenantAttendanceWorkspace
      data={data}
      focusEmployeeId={params.employeeId ?? null}
      initialAppliedFilters={{
        search: params.search ?? '',
        department: params.department ?? '',
        attendanceState: params.attendanceState ?? '',
        workMode: params.workMode ?? ''
      }}
      initialDateDisplaySettings={{
        dateFormat: normalizeDisplayDateFormat(settings.dateFormat),
        timeFormat: normalizeDisplayTimeFormat(settings.timeFormat)
      }}
    />
  );
}
