import { NextRequest } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';

export const getEmployeeBandReportRouteContext = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request, {
    allowDraft: true
  });

  if (!tenant) {
    throw new ValidationError('Tenant context is required');
  }

  const params = request.nextUrl.searchParams;

  return {
    session,
    tenantId: tenant.tenantId,
    filters: {
      bandId: params.get('bandId'),
      status: params.get('status') as 'active' | 'archived' | 'all' | null,
      departmentId: params.get('departmentId'),
      officeId: params.get('officeId'),
      employeeStatus: params.get('employeeStatus'),
      fromDate: params.get('fromDate'),
      toDate: params.get('toDate'),
      search: params.get('search')
    }
  };
};
