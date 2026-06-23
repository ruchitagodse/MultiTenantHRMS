import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { freezePayrollAttendance } from '@/modules/payroll-management';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    periodId: string;
  }>;
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { periodId } = await params;
    const summaries = await freezePayrollAttendance(periodId, session);
    return NextResponse.json({ summaries });
  } catch (error) {
    return toErrorResponse(error);
  }
}
