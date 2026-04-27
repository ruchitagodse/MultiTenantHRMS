import { NextRequest, NextResponse } from 'next/server';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { getBrandingForTenant } from '@/modules/tenant-settings';
import { toErrorResponse } from '@/shared/http/error-response';
import { ValidationError } from '@/shared/errors';

export async function GET(request: NextRequest) {
  try {
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const branding = await getBrandingForTenant(tenant.tenantId);

    return NextResponse.json({
      branding
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
