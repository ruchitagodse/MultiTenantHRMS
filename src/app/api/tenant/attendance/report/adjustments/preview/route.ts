import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { previewAttendanceReportAdjustment } from '@/modules/attendance/attendance-report-store.service';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../../route-helpers';

const bodySchema = z.object({
  employeeId: z.string().trim().min(1).max(64),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format'),
  type: z.string().trim().min(1).max(40)
});

/** Shows what an adjustment would change, without saving anything. */
export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = bodySchema.safeParse(await request.json().catch(() => null));

      if (!parsed.success) {
        throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid request');
      }

      return NextResponse.json(await previewAttendanceReportAdjustment(session, parsed.data));
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
