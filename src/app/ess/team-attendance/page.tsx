import { redirect } from 'next/navigation';
import { TeamAttendanceBoard } from '@/components/ess/team-attendance-board';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getManagerTeamAttendanceSummary } from '@/modules/attendance';

type EssTeamAttendancePageProps = {
  searchParams?: Promise<{
    fromDate?: string;
    toDate?: string;
    search?: string;
    attendanceState?: string;
    page?: string;
    pageSize?: string;
  }>;
};

export default async function EssTeamAttendancePage({
  searchParams
}: EssTeamAttendancePageProps) {
  const session = assertTenantSession(await getCurrentServerSession());
  const params = (await searchParams) ?? {};
  const teamAttendance = await getManagerTeamAttendanceSummary(session, {
    fromDate: params.fromDate,
    toDate: params.toDate,
    search: params.search,
    attendanceState: params.attendanceState,
    page: params.page ? Number(params.page) : 1,
    pageSize: params.pageSize ? Number(params.pageSize) : 25
  });

  if (!teamAttendance) {
    redirect('/ess');
  }

  return <TeamAttendanceBoard data={teamAttendance} />;
}
