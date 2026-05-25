import type { TenantScopedSession } from '@/modules/auth-session/types';
import {
  getEssAttendanceCalendarMonthData,
  getEssAttendancePageShellData
} from '@/modules/attendance';
import { EssAttendanceMonthSection } from '@/components/ess/ess-attendance-month-section';
import { measureAsync } from '@/shared/perf/timing';

type AttendanceMonthStreamProps = {
  session: TenantScopedSession;
  data: Awaited<ReturnType<typeof getEssAttendancePageShellData>>;
};

export async function AttendanceMonthStream({
  session,
  data
}: AttendanceMonthStreamProps) {
  const calendarMonth = await measureAsync(
    'ess.attendance.page.month',
    () => getEssAttendanceCalendarMonthData(session, data.currentMonthKey),
    {
      tenantId: session.tenantId,
      membershipId: session.membershipId,
      monthKey: data.currentMonthKey
    }
  );

  return <EssAttendanceMonthSection data={data} initialCalendarMonth={calendarMonth} />;
}
