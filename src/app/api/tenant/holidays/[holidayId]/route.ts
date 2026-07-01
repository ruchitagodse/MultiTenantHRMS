import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { deleteHoliday, getHolidayById, updateHoliday } from '@/modules/holidays';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type UpdateHolidayBody = {
  name?: string;
  holidayDate?: string;
  scope?: 'tenant' | 'department';
  holidayType?: 'compulsory' | 'optional';
  departmentId?: string | null;
};

type RouteContext = {
  params: Promise<{
    holidayId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { holidayId } = await context.params;
    const holiday = await getHolidayById(holidayId, tenant.tenantId, session);

    return NextResponse.json({
      holiday
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  // Note: The holiday type box is hidden in the frontend, and by default, all new/updated holidays are set to compulsory.
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { holidayId } = await context.params;
    const body = (await request.json()) as UpdateHolidayBody;
    const holiday = await updateHoliday(
      {
        holidayId,
        tenantId: tenant.tenantId,
        name: body.name,
        holidayDate: body.holidayDate,
        scope: body.scope,
        // holidayType: body.holidayType,
        holidayType: 'compulsory',
        departmentId: body.departmentId
      },
      session
    );

    return NextResponse.json({
      holiday
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { holidayId } = await context.params;
    const holiday = await deleteHoliday(holidayId, tenant.tenantId, session);

    return NextResponse.json({
      holiday
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
