import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAttendanceReportDayHistory } from '@/modules/attendance/attendance-report-store.service';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

const querySchema = z.object({
  employeeId: z.string().trim().min(1).max(64),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
});

export async function GET(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = querySchema.safeParse({
        employeeId: request.nextUrl.searchParams.get('employeeId'),
        date: request.nextUrl.searchParams.get('date')
      });

      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid request');
      }

      return NextResponse.json(await getAttendanceReportDayHistory(session, parsed.data));
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
