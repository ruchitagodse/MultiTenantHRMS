import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { getExitDocumentPolicy, updateExitDocumentPolicy } from '@/modules/exit-documents/exit-document-policy.service';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const context = async (request: NextRequest) => { const session = assertTenantSession(await getCurrentSessionFromRequest(request)); const tenant = await getTenantContextFromRequest(request); if (!tenant) throw new ValidationError('Tenant context is required'); return { session, tenantId: tenant.tenantId }; };
export async function GET(request: NextRequest) { try { const { session, tenantId } = await context(request); return NextResponse.json({ policy: await getExitDocumentPolicy(tenantId, session) }); } catch (error) { return toErrorResponse(error); } }
export async function PUT(request: NextRequest) { try { const { session, tenantId } = await context(request); return NextResponse.json({ policy: await updateExitDocumentPolicy(tenantId, (await request.json() as { policy?: unknown }).policy, session) }); } catch (error) { return toErrorResponse(error); } }
