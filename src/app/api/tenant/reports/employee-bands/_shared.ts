import { NextRequest } from 'next/server';
import { EmployeeProfileStatus } from '@prisma/client';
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
  const employeeStatusParam = params.get('employeeStatus');
  const employeeStatus = Object.values(EmployeeProfileStatus).includes(
    employeeStatusParam as EmployeeProfileStatus
  )
    ? (employeeStatusParam as EmployeeProfileStatus)
    : null;

  return {
    session,
    tenantId: tenant.tenantId,
    filters: {
      bandId: params.get('bandId'),
      status: params.get('status') as 'active' | 'archived' | 'all' | null,
      assignment: params.get('assignment') as 'assigned' | 'unassigned' | null,
      departmentId: params.get('departmentId'),
      officeId: params.get('officeId'),
      employeeStatus,
      fromDate: params.get('fromDate'),
      toDate: params.get('toDate'),
      search: params.get('search'),
      includeArchived: params.get('includeArchived') === 'true',
      page: Number(params.get('page') ?? '1'),
      pageSize: Number(params.get('pageSize') ?? '10')
    }
  };
};
