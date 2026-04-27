import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { createOffice, listOffices } from '@/modules/offices';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateOfficeBody = {
  name?: string;
  country?: string;
  timezone?: string;
  contactNumber?: string | null;
  contactEmail?: string | null;
  isHq?: boolean;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const offices = await listOffices(tenant.tenantId, session);

    return NextResponse.json({
      offices
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(
      await getCurrentSessionFromRequest(request)
    );
    const tenant = await getTenantContextFromRequest(request, {
      allowDraft: true
    });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateOfficeBody;
    const office = await createOffice(
      {
        tenantId: tenant.tenantId,
        name: body.name ?? '',
        country: body.country ?? '',
        timezone: body.timezone ?? 'Asia/Calcutta',
        contactNumber: body.contactNumber ?? null,
        contactEmail: body.contactEmail ?? null,
        isHq: body.isHq ?? false
      },
      session
    );

    return NextResponse.json(
      {
        office
      },
      {
        status: 201
      }
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
