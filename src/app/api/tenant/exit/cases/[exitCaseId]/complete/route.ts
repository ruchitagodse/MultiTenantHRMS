import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { completeExitCase } from '@/modules/exit-cases';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
export async function POST(request: NextRequest, { params }: { params: Promise<{ exitCaseId: string }> }) { try { const session = assertTenantSession(await getCurrentSessionFromRequest(request)); const tenant = await getTenantContextFromRequest(request); if (!tenant) throw new ValidationError('Tenant context is required'); return NextResponse.json({ exitCase: await completeExitCase((await params).exitCaseId, tenant.tenantId, session) }); } catch (error) { return toErrorResponse(error); } }
