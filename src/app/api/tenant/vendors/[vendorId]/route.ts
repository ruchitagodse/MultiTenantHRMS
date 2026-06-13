import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import {
  archiveVendor,
  getVendorById,
  updateVendor
} from '@/modules/vendor-master';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    vendorId: string;
  }>;
};

type UpdateVendorBody = {
  vendorName?: string;
  vendorCode?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  taxId?: string | null;
  website?: string | null;
  notes?: string | null;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { vendorId } = await params;
    const vendor = await getVendorById(vendorId, tenant.tenantId, session);

    return NextResponse.json({ vendor });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { vendorId } = await params;
    const body = (await request.json()) as UpdateVendorBody;
    const vendor = await updateVendor(
      {
        tenantId: tenant.tenantId,
        vendorId,
        vendorName: body.vendorName,
        vendorCode: body.vendorCode,
        contactPerson: body.contactPerson,
        email: body.email,
        phone: body.phone,
        addressLine1: body.addressLine1,
        addressLine2: body.addressLine2,
        city: body.city,
        state: body.state,
        postalCode: body.postalCode,
        country: body.country,
        taxId: body.taxId,
        website: body.website,
        notes: body.notes
      },
      session
    );

    return NextResponse.json({ vendor });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { vendorId } = await params;
    const vendor = await archiveVendor(vendorId, tenant.tenantId, session);

    return NextResponse.json({ vendor });
  } catch (error) {
    return toErrorResponse(error);
  }
}
