import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { getTenantAnnualLeaveReport } from '@/modules/leave-report';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    if (session.role !== 'tenant_admin') throw new ForbiddenError('Tenant admin session required');
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) throw new ValidationError('Tenant context is required');
    const year = Number(request.nextUrl.searchParams.get('year') ?? new Date().getFullYear());
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new ValidationError('A valid report year is required');
    const search = request.nextUrl.searchParams.get('search') ?? undefined;
    const department = request.nextUrl.searchParams.get('department') ?? undefined;
    const employmentStatus = request.nextUrl.searchParams.get('employmentStatus') ?? undefined;
    if ((search?.length ?? 0) > 120 || (department?.length ?? 0) > 120 || (employmentStatus?.length ?? 0) > 80) throw new ValidationError('Invalid report filter');
    return NextResponse.json({ year, employees: await getTenantAnnualLeaveReport(tenant.tenantId, year, { search, department, employmentStatus }) });
  } catch (error) { return toErrorResponse(error); }
}
