import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import {
  getPerformancePeriodSettings,
  updatePerformancePeriodSettings
} from '@/modules/performance-settings';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdatePerformancePeriodSettingsBody = {
  weekStartsOn?:
    | 'monday'
    | 'tuesday'
    | 'wednesday'
    | 'thursday'
    | 'friday'
    | 'saturday'
    | 'sunday';
  fiscalYearStartMonth?: number;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const settings = await getPerformancePeriodSettings(tenant.tenantId, session);

    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as UpdatePerformancePeriodSettingsBody;
    const settings = await updatePerformancePeriodSettings(
      {
        tenantId: tenant.tenantId,
        weekStartsOn: body.weekStartsOn ?? 'monday',
        fiscalYearStartMonth: body.fiscalYearStartMonth ?? 4
      },
      session
    );

    return NextResponse.json({ settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}
