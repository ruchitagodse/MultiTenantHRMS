import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { previewTenantAccrualRefresh } from '@/modules/leave-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');
    const body = (await request.json().catch(() => ({}))) as { accrualMonthKey?: string };
    if (!body.accrualMonthKey) throw new ValidationError('Accrual month is required');
    return NextResponse.json({ preview: await previewTenantAccrualRefresh(tenant.tenantId, session, body.accrualMonthKey) });
  } catch (error) {
    return toErrorResponse(error);
  }
}
