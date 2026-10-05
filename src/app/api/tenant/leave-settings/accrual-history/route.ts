import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  getTenantAccrualHistory,
  getTenantAccrualMonthDetails
} from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');

    const month = request.nextUrl.searchParams.get('month');
    if (month) {
      return NextResponse.json({
        details: await getTenantAccrualMonthDetails(tenant.tenantId, session, month)
      });
    }

    return NextResponse.json({ history: await getTenantAccrualHistory(tenant.tenantId, session) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
