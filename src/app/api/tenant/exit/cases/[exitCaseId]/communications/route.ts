import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { sendExitResignationAcceptance } from '@/modules/exit-cases';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest, { params }: { params: Promise<{ exitCaseId: string }> }) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);
    if (!tenant) throw new ValidationError('Tenant context is required');
    const body = await request.json() as { action?: string };
    const exitCaseId = (await params).exitCaseId;
    if (body.action === 'send_resignation_acceptance') return NextResponse.json({ delivery: await sendExitResignationAcceptance(exitCaseId, tenant.tenantId, session) });
    if (body.action === 'send_client_lwd_notification') { const { sendExitClientLwdNotification } = await import('@/modules/exit-cases'); return NextResponse.json({ delivery: await sendExitClientLwdNotification(exitCaseId, tenant.tenantId, session) }); }
    throw new ValidationError('Unknown communication action');
  } catch (error) { return toErrorResponse(error); }
}
