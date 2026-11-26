import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { syncAttendanceReportForMonth } from '@/modules/attendance/attendance-report-store.service';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

const bodySchema = z.object({
  month: z.string().trim().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must use YYYY-MM format'),
  includeToday: z.boolean().optional(),
  /** Recalculate every employee instead of only the ones who changed. */
  full: z.boolean().optional()
});

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = bodySchema.safeParse(await request.json().catch(() => null));

      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid request');
      }

      return NextResponse.json(await syncAttendanceReportForMonth(session, parsed.data));
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
