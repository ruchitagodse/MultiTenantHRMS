import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createAttendanceReportAdjustment,
  revokeAttendanceReportAdjustment
} from '@/modules/attendance/attendance-report-store.service';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

const createSchema = z.object({
  employeeId: z.string().trim().min(1).max(64),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format'),
  type: z.string().trim().min(1).max(40),
  reason: z.string().trim().min(3, 'A reason is required').max(500)
});

const revokeSchema = z.object({
  adjustmentId: z.string().trim().min(1).max(64),
  reason: z.string().trim().max(500).optional()
});

const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? 'Invalid request';

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = createSchema.safeParse(await request.json().catch(() => null));

      if (!parsed.success) {
        throw new ValidationError(firstIssue(parsed.error));
      }

      return NextResponse.json(await createAttendanceReportAdjustment(session, parsed.data), { status: 201 });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}

export async function DELETE(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });
      const parsed = revokeSchema.safeParse(await request.json().catch(() => null));

      if (!parsed.success) {
        throw new ValidationError(firstIssue(parsed.error));
      }

      return NextResponse.json(await revokeAttendanceReportAdjustment(session, parsed.data));
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
