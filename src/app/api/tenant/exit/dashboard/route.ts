import { ExitCaseStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getExitDashboardSummary } from '@/modules/exit-dashboard';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) throw new ValidationError('Tenant context is required');
    const query = request.nextUrl.searchParams;
    const filters = {
      search: query.get('search') ?? undefined,
      departmentId: query.get('departmentId') ?? undefined,
      officeId: query.get('officeId') ?? undefined,
      caseOwnerMembershipId: query.get('caseOwnerMembershipId') ?? undefined,
      exitReason: query.get('exitReason') ?? undefined,
      status: (query.get('status') as ExitCaseStatus) ?? undefined,
      lwdFrom: query.get('lwdFrom') ?? undefined,
      lwdTo: query.get('lwdTo') ?? undefined
    };
    return NextResponse.json(await getExitDashboardSummary(tenant.tenantId, filters, session));
  } catch (error) {
    return toErrorResponse(error);
  }
}
