import { ExitCaseStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { initiateExitCase, listExitCases } from '@/modules/exit-cases';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const getTenantSession = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request);
  if (!tenant) throw new ValidationError('Tenant context is required');
  return { session, tenantId: tenant.tenantId };
};

export async function GET(request: NextRequest) {
  try {
    const { session, tenantId } = await getTenantSession(request);
    const query = request.nextUrl.searchParams;
    const cases = await listExitCases(tenantId, {
      search: query.get('search') ?? undefined,
      departmentId: query.get('departmentId') ?? undefined,
      officeId: query.get('officeId') ?? undefined,
      caseOwnerMembershipId: query.get('caseOwnerMembershipId') ?? undefined,
      exitReason: query.get('exitReason') ?? undefined,
      status: (query.get('status') as ExitCaseStatus) ?? undefined,
      lwdFrom: query.get('lwdFrom') ?? undefined,
      lwdTo: query.get('lwdTo') ?? undefined
    }, session);
    return NextResponse.json({ cases });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, tenantId } = await getTenantSession(request);
    const body = await request.json() as {
      employeeId: string;
      exitReason: string;
      remarks?: string | null;
      resignationDate?: string | null;
      noticePeriodDays?: number | null;
      proposedLastWorkingDay?: string | null;
      caseOwnerMembershipId?: string | null;
    };
    const exitCase = await initiateExitCase({ ...body, tenantId }, session);
    return NextResponse.json({ exitCase }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
