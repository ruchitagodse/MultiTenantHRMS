import { NextRequest, NextResponse } from 'next/server';
import { finalizePayrollAttendanceForMonth } from '@/modules/payroll-management';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import {
  requireTenantAttendanceSession,
  withTenantAttendanceRequestContext
} from '../../route-helpers';

type FinalizeAttendanceReportBody = {
  month?: string;
};

const isValidMonthKey = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      // Checks the signed-in user, the tenant and that the session belongs to this tenant.
      const { session } = await requireTenantAttendanceSession(request, { allowDraft: true });

      const body = (await request.json().catch(() => null)) as FinalizeAttendanceReportBody | null;
      const month = body?.month?.trim() ?? '';

      if (!isValidMonthKey(month)) {
        throw new ValidationError('Month must use YYYY-MM format');
      }

      const [periodYearPart, periodMonthPart] = month.split('-');

      const result = await finalizePayrollAttendanceForMonth(
        {
          periodYear: Number(periodYearPart),
          periodMonth: Number(periodMonthPart)
        },
        session
      );

      return NextResponse.json({ period: result.period, summaries: result.summaries });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
