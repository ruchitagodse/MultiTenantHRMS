import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { createVendor, listVendors } from '@/modules/vendor-master';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type CreateVendorBody = {
  vendorName?: string;
  vendorCode?: string | null;
  serviceCategory?: string | null;
  subCategory?: string | null;
  ownerName?: string | null;
  ownerNumber?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  pocPhoneNumber?: string | null;
  gstNumber?: string | null;
  pan?: string | null;
  bankAccountNo?: string | null;
  accountName?: string | null;
  ifscCode?: string | null;
  paymentTerms?: string | null;
  rateCardReference?: string | null;
  tdsPercentageApplicable?: number | null;
  billingAddress?: string | null;
  currentCity?: string | null;
  serviceLocation?: string | null;
  establishedYear?: number | null;
  vendorRating?: number | null;
  introducedBy?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  taxId?: string | null;
  website?: string | null;
  notes?: string | null;
  remarks?: string | null;
};

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const includeArchivedParam = request.nextUrl.searchParams.get('includeArchived');
    const includeArchived =
      includeArchivedParam === '1' ||
      includeArchivedParam === 'true' ||
      includeArchivedParam === 'yes';
    const search = request.nextUrl.searchParams.get('search');

    const vendors = await listVendors(tenant.tenantId, session, {
      includeArchived,
      search
    });

    return NextResponse.json({ vendors });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const body = (await request.json()) as CreateVendorBody;
    const vendor = await createVendor(
      {
        tenantId: tenant.tenantId,
        vendorName: body.vendorName ?? '',
        vendorCode: body.vendorCode ?? '',
        serviceCategory: body.serviceCategory ?? null,
        subCategory: body.subCategory ?? null,
        ownerName: body.ownerName ?? null,
        ownerNumber: body.ownerNumber ?? null,
        contactPerson: body.contactPerson ?? null,
        email: body.email ?? null,
        phone: body.phone ?? null,
        pocPhoneNumber: body.pocPhoneNumber ?? null,
        gstNumber: body.gstNumber ?? null,
        pan: body.pan ?? null,
        bankAccountNo: body.bankAccountNo ?? null,
        accountName: body.accountName ?? null,
        ifscCode: body.ifscCode ?? null,
        paymentTerms: body.paymentTerms ?? null,
        rateCardReference: body.rateCardReference ?? null,
        tdsPercentageApplicable: body.tdsPercentageApplicable ?? null,
        billingAddress: body.billingAddress ?? null,
        currentCity: body.currentCity ?? null,
        serviceLocation: body.serviceLocation ?? null,
        establishedYear: body.establishedYear ?? null,
        vendorRating: body.vendorRating ?? null,
        introducedBy: body.introducedBy ?? null,
        addressLine1: body.addressLine1 ?? null,
        addressLine2: body.addressLine2 ?? null,
        city: body.city ?? null,
        state: body.state ?? null,
        postalCode: body.postalCode ?? null,
        country: body.country ?? null,
        taxId: body.taxId ?? null,
        website: body.website ?? null,
        notes: body.notes ?? null,
        remarks: body.remarks ?? null
      },
      session
    );

    return NextResponse.json({ vendor }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
