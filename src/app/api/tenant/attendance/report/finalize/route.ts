import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { finalizePayrollAttendanceForMonth } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { withTenantAttendanceRequestContext } from '../../route-helpers';

type FinalizeAttendanceReportBody = {
  month?: string;
};

const isValidMonthKey = (value: string) => /^\d{4}-\d{2}$/.test(value);

export async function POST(request: NextRequest) {
  return withTenantAttendanceRequestContext(request, async () => {
    try {
      const session = assertTenantSession(await getCurrentSessionFromRequest(request));
      const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

      if (!tenant) {
        throw new ValidationError('Tenant context is required');
      }

      const body = (await request.json().catch(() => null)) as FinalizeAttendanceReportBody | null;
      const month = body?.month?.trim() ?? '';

      if (!isValidMonthKey(month)) {
        throw new ValidationError('Month must use YYYY-MM format');
      }

      const [periodYearPart, periodMonthPart] = month.split('-');
      const periodYear = Number(periodYearPart);
      const periodMonth = Number(periodMonthPart);

      const result = await finalizePayrollAttendanceForMonth(
        {
          periodYear,
          periodMonth
        },
        session
      );

      return NextResponse.json({ period: result.period, summaries: result.summaries });
    } catch (error) {
      return toErrorResponse(error);
    }
  });
}
