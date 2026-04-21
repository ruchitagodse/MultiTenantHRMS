import { EssAttendanceWorkspace } from '@/components/ess/ess-attendance-workspace';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssAttendanceWorkspaceData } from '@/modules/attendance';

export default async function EssAttendancePage() {
  const session = assertTenantSession(await getCurrentServerSession());
  const data = await getEssAttendanceWorkspaceData(session);
  const initialNowIso = new Date().toISOString();

  return <EssAttendanceWorkspace data={data} initialNowIso={initialNowIso} />;
}
