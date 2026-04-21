import { redirect } from 'next/navigation';
import { TeamAttendanceBoard } from '@/components/ess/team-attendance-board';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getManagerTeamAttendanceSummary } from '@/modules/attendance';

export default async function EssTeamAttendancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const teamAttendance = await getManagerTeamAttendanceSummary(session);

  if (!teamAttendance) {
    redirect('/ess');
  }

  return <TeamAttendanceBoard data={teamAttendance} />;
}
