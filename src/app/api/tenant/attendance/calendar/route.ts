import { NextRequest, NextResponse } from 'next/server';
import { getEssAttendanceCalendarMonthData } from '@/modules/attendance';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../route-helpers';

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request);

      const month = request.nextUrl.searchParams.get('month');

      if (!month) {
        throw new ValidationError('Month is required');
      }

      const calendarMonth = await getEssAttendanceCalendarMonthData(session, month);

      return NextResponse.json({
        calendarMonth
      });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
