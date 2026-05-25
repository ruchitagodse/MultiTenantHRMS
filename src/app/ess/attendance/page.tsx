import { Suspense } from 'react';
import { EssAttendanceWorkspace } from '@/components/ess/ess-attendance-workspace';
import { EssAttendanceMonthSkeleton } from '@/components/ess/ess-attendance-month-skeleton';
import { assertTenantSession } from '@/modules/auth-session';
import { getCurrentServerSession } from '@/modules/auth-session/request';
import { getEssAttendancePageShellData } from '@/modules/attendance';
import { measureAsync } from '@/shared/perf/timing';
import { AttendanceMonthStream } from './attendance-month-stream';

export default async function EssAttendancePage() {
  const session = assertTenantSession(
    await measureAsync('ess.attendance.page.session', () => getCurrentServerSession())
  );
  const data = await measureAsync(
    'ess.attendance.page.shell',
    () => getEssAttendancePageShellData(session),
    {
      tenantId: session.tenantId,
      membershipId: session.membershipId
    }
  );
  const initialNowIso = new Date().toISOString();

  return (
    <div className="space-y-6">
      <EssAttendanceWorkspace data={data} initialNowIso={initialNowIso} />
      <Suspense fallback={<EssAttendanceMonthSkeleton />}>
        <AttendanceMonthStream session={session} data={data} />
      </Suspense>
    </div>
  );
}
