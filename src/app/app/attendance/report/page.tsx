import { TenantAttendanceReportWorkspace } from '@/components/tenant/tenant-attendance-report-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantMonthlyAttendanceReportData } from '@/modules/attendance';

type TenantAttendanceReportPageProps = {
  searchParams?: Promise<{
    month?: string;
  }>;
};

export default async function TenantAttendanceReportPage({
  searchParams
}: TenantAttendanceReportPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const data = await getTenantMonthlyAttendanceReportData(session, {
    month: params.month
  });

  return <TenantAttendanceReportWorkspace data={data} />;
}
