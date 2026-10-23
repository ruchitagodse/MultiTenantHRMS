import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { updateWorkManagementSettings } from '@/modules/tenant-settings';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function PUT(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');

    const body = (await request.json()) as {
      timeLogEditRestrictionEnabled?: unknown;
      timeLogEditWindowDays?: unknown;
    };

    return NextResponse.json(await updateWorkManagementSettings({
      tenantId: tenant.tenantId,
      timeLogEditRestrictionEnabled: body.timeLogEditRestrictionEnabled === true,
      timeLogEditWindowDays: Number(body.timeLogEditWindowDays)
    }, session));
  } catch (error) {
    return toErrorResponse(error);
  }
}
