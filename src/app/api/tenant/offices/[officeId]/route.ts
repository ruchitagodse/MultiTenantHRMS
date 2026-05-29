import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { archiveOffice, getOfficeById, restoreOffice, updateOffice } from '@/modules/offices';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteContext = {
  params: Promise<{
    officeId: string;
  }>;
};

type UpdateOfficeBody = {
  name?: string;
  country?: string;
  timezone?: string;
  contactNumber?: string | null;
  contactEmail?: string | null;
  isHq?: boolean;
};

export async function GET(request: NextRequest, context: RouteContext) {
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

    const { officeId } = await context.params;
    const office = await getOfficeById(officeId, tenant.tenantId, session);

    return NextResponse.json({
      office
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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

    const { officeId } = await context.params;
    const body = (await request.json()) as UpdateOfficeBody & { action?: 'restore' };
    if (body.action === 'restore') {
      const office = await restoreOffice(officeId, tenant.tenantId, session);

      return NextResponse.json({
        office
      });
    }

    const office = await updateOffice(
      {
        officeId,
        tenantId: tenant.tenantId,
        name: body.name,
        country: body.country,
        timezone: body.timezone,
        contactNumber: body.contactNumber,
        contactEmail: body.contactEmail,
        isHq: body.isHq
      },
      session
    );

    return NextResponse.json({
      office
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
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

    const { officeId } = await context.params;
    const office = await archiveOffice(officeId, tenant.tenantId, session);

    return NextResponse.json({
      office
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
