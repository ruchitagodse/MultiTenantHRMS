import type { TenantScopedSession } from '@/modules/auth-session/types';
import {
  getEssAttendanceCalendarMonthData,
  getEssAttendancePageShellData
} from '@/modules/attendance';
import { EssAttendanceMonthSection } from '@/components/ess/ess-attendance-month-section';

type AttendanceMonthStreamProps = {
  session: TenantScopedSession;
  data: Awaited<ReturnType<typeof getEssAttendancePageShellData>>;
};

export async function AttendanceMonthStream({
  session,
  data
}: AttendanceMonthStreamProps) {
  const calendarMonth = await getEssAttendanceCalendarMonthData(
    session,
    data.currentMonthKey
  );

  return <EssAttendanceMonthSection data={data} initialCalendarMonth={calendarMonth} />;
}
