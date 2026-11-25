import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
import { applyExitHandover, getExitHandover } from '@/modules/exit-handover/exit-handover.service';

type Params = { params: Promise<{ exitCaseId: string }> };
const context = async (request: NextRequest, params: Params['params']) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request);
  if (!tenant) throw new ValidationError('Tenant context is required');
  return { session, tenantId: tenant.tenantId, exitCaseId: (await params).exitCaseId };
};
export async function GET(request: NextRequest, { params }: Params) {
  try {
    const { session, tenantId, exitCaseId } = await context(request, params);
    return NextResponse.json(await getExitHandover(exitCaseId, tenantId, session));
  } catch (error) { return toErrorResponse(error); }
}
export async function POST(request: NextRequest, { params }: Params) {
  try {
    const { session, tenantId, exitCaseId } = await context(request, params);
    return NextResponse.json(await applyExitHandover(exitCaseId, tenantId, await request.json(), session));
  } catch (error) { return toErrorResponse(error); }
}
