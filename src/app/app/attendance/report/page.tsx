import { TenantAttendanceReportWorkspace } from '@/components/tenant/tenant-attendance-report-workspace';
import type { AttendanceReportTab } from '@/components/tenant/attendance-report-tabs';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getTenantAttendanceReportPageData } from '@/modules/attendance/attendance-report-store.service';

type TenantAttendanceReportPageProps = {
  searchParams?: Promise<{
    month?: string;
    live?: string;
    page?: string;
    pageSize?: string;
    q?: string;
    department?: string;
    tab?: string;
  }>;
};

export default async function TenantAttendanceReportPage({
  searchParams
}: TenantAttendanceReportPageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const { data, meta } = await getTenantAttendanceReportPageData(session, {
    month: params.month,
    live: params.live === '1',
    page: params.page,
    pageSize: params.pageSize,
    q: params.q,
    department: params.department
  });

  const requestedTab = params.tab;
  const initialTab: AttendanceReportTab = requestedTab === 'live' || requestedTab === 'report' || requestedTab === 'lop'
    ? requestedTab
    : meta.source === 'live' ? 'live' : 'report';

  return <TenantAttendanceReportWorkspace data={data} meta={meta} initialTab={initialTab} />;
}
