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
    const now = new Date();
    const currentFinancialYear = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    const periodMode = request.nextUrl.searchParams.get('period') ?? 'financial_year';
    const year = Number(request.nextUrl.searchParams.get('year') ?? currentFinancialYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new ValidationError('A valid report year is required');
    if (periodMode !== 'financial_year' && periodMode !== 'to_date') throw new ValidationError('A valid report period is required');
    const search = request.nextUrl.searchParams.get('search') ?? undefined;
    const department = request.nextUrl.searchParams.get('department') ?? undefined;
    const employmentStatus = request.nextUrl.searchParams.get('employmentStatus') ?? undefined;
    if ((search?.length ?? 0) > 120 || (department?.length ?? 0) > 120 || (employmentStatus?.length ?? 0) > 80) throw new ValidationError('Invalid report filter');
    const period = periodMode === 'to_date'
      ? { mode: 'to_date' as const, label: 'Joining date to today' }
      : { mode: 'financial_year' as const, startYear: year, label: `Apr ${year} – Mar ${year + 1}` };
    return NextResponse.json({ year, period, employees: await getTenantAnnualLeaveReport(tenant.tenantId, periodMode === 'to_date' ? { mode: 'to_date' } : { mode: 'financial_year', startYear: year }, { search, department, employmentStatus }) });
  } catch (error) { return toErrorResponse(error); }
}
