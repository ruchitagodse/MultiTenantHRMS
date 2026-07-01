import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createHoliday, listHolidays } from '@/modules/holidays';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateHolidayBody = {
  name?: string;
  holidayDate?: string;
  scope?: 'tenant' | 'department';
  holidayType?: 'compulsory' | 'optional';
  departmentId?: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const response = await listHolidays(tenant.tenantId, session);

    return NextResponse.json(response);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  // Note: The holiday type box is hidden in the frontend, and by default, all new/updated holidays are set to compulsory.
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateHolidayBody;
    const holiday = await createHoliday(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        holidayDate: body.holidayDate ?? '',
        scope: body.scope ?? 'tenant',
        // holidayType: body.holidayType ?? 'compulsory',
        holidayType: 'compulsory',
        departmentId: body.departmentId ?? null
      },
      session
    );

    return NextResponse.json(
      {
        holiday
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
