import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { runTenantAccrualRefresh } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RunAccrualBody = {
  asOfDate?: string | null;
  accrualMonthKey?: string | null;
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json().catch(() => ({}))) as RunAccrualBody;
    const asOfDate = body.asOfDate ? new Date(body.asOfDate) : new Date();

    const result = await runTenantAccrualRefresh(tenant.tenantId, session, asOfDate, body.accrualMonthKey ?? undefined);

    return NextResponse.json({
      run: result
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
