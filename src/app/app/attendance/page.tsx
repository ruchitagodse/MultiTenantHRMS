import { TenantAttendanceWorkspace } from '@/components/tenant/tenant-attendance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantAttendanceWorkspaceData } from '@/modules/attendance';

type TenantAttendancePageProps = {
  searchParams?: Promise<{
    fromDate?: string;
    toDate?: string;
    employeeId?: string;
  }>;
};

export default async function TenantAttendancePage({
  searchParams
}: TenantAttendancePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const data = await getTenantAttendanceWorkspaceData(session, {
    fromDate: params.fromDate,
    toDate: params.toDate
  });

  return (
    <TenantAttendanceWorkspace
      data={data}
      focusEmployeeId={params.employeeId ?? null}
    />
  );
}
