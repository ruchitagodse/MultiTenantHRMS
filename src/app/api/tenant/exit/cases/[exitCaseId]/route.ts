import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getExitCaseById, updateExitCase } from '@/modules/exit-cases';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = { params: Promise<{ exitCaseId: string }> };
const getTenantSession = async (request: NextRequest) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request);
  if (!tenant) throw new ValidationError('Tenant context is required');
  return { session, tenantId: tenant.tenantId };
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getTenantSession(request);
    const { exitCaseId } = await params;
    return NextResponse.json({ exitCase: await getExitCaseById(exitCaseId, tenantId, session) });
  } catch (error) { return toErrorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId } = await getTenantSession(request);
    const { exitCaseId } = await params;
    const body = await request.json() as Record<string, unknown>;
    return NextResponse.json({ exitCase: await updateExitCase(exitCaseId, { ...body, tenantId }, session) });
  } catch (error) { return toErrorResponse(error); }
}
