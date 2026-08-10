import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { assignExitCaseOwner } from '@/modules/exit-cases';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = { params: Promise<{ exitCaseId: string }> };
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) throw new ValidationError('Tenant context is required');
    const { exitCaseId } = await params;
    const body = await request.json() as { ownerMembershipId?: string };
    if (!body.ownerMembershipId) throw new ValidationError('ownerMembershipId is required');
    return NextResponse.json({ exitCase: await assignExitCaseOwner(exitCaseId, tenant.tenantId, body.ownerMembershipId, session) });
  } catch (error) { return toErrorResponse(error); }
}
