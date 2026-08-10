import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getExitDashboardSummary } from '@/modules/exit-dashboard';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';
export async function GET(request: NextRequest) { try { const session = assertTenantSession(await getCurrentSessionFromRequest(request)); const tenant = await getTenantContextFromRequest(request); if (!tenant) throw new ValidationError('Tenant context is required'); const summary = await getExitDashboardSummary(tenant.tenantId, {}, session); return NextResponse.json({ alerts: summary.priorityCases, overdueLwdCount: summary.overdueLwdCount }); } catch (error) { return toErrorResponse(error); } }
