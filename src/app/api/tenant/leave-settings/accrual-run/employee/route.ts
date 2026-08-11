import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { runEmployeeAccrualForMonth } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');
    const body = (await request.json().catch(() => ({}))) as { employeeId?: string; accrualMonthKey?: string };
    if (!body.employeeId || !body.accrualMonthKey) throw new ValidationError('Employee and accrual month are required');
    return NextResponse.json({ result: await runEmployeeAccrualForMonth(tenant.tenantId, session, body.employeeId, body.accrualMonthKey) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
