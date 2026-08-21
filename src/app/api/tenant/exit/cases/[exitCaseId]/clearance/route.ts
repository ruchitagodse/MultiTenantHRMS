import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { completeExitClearance, generateExitClearanceChecklist, getExitClearance, recordAccessDeprovision, recordDepartmentClearance, recordExitAssetRecovery, setExitClearanceBlocked, addExitClearanceEvidence, deallocateExitClearanceAsset, uploadExitClearanceEvidence } from '@/modules/exit-clearance';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = { params: Promise<{ exitCaseId: string }> };

const context = async (request: NextRequest, params: RouteParams['params']) => {
  const session = assertTenantSession(await getCurrentSessionFromRequest(request));
  const tenant = await getTenantContextFromRequest(request);
  if (!tenant) throw new ValidationError('Tenant context is required');
  return { session, tenantId: tenant.tenantId, exitCaseId: (await params).exitCaseId };
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId, exitCaseId } = await context(request, params);
    return NextResponse.json({ clearance: await getExitClearance(exitCaseId, tenantId, session) });
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId, exitCaseId } = await context(request, params);
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const form = await request.formData();
      const action = form.get('action');
      const itemType = form.get('itemType');
      const itemId = form.get('itemId');
      const file = form.get('file');
      if (action !== 'evidence' || typeof itemType !== 'string' || typeof itemId !== 'string' || !(file instanceof File)) {
        throw new ValidationError('Evidence upload requires an item type, item, and file');
      }
      return NextResponse.json({
        evidence: await uploadExitClearanceEvidence(
          exitCaseId,
          tenantId,
          { itemType: itemType as 'asset' | 'department' | 'access', itemId, file },
          session
        )
      });
    }
    const body = await request.json() as { action?: string; id?: string; status?: string; note?: string | null; blockedReason?: string; documentId?: string };
    if (body.action === 'generate') return NextResponse.json({ clearance: await generateExitClearanceChecklist(exitCaseId, tenantId, session) });
    if (body.action === 'complete') return NextResponse.json({ clearance: await completeExitClearance(exitCaseId, tenantId, session) });
    if (body.action === 'block') return NextResponse.json({ clearance: await setExitClearanceBlocked(exitCaseId, tenantId, body.blockedReason ?? '', session) });
    if (body.action === 'evidence') {
      if (!body.id || !body.status || !body.documentId) throw new ValidationError('id, status (itemType) and documentId are required for evidence');
      return NextResponse.json({ evidence: await addExitClearanceEvidence(exitCaseId, tenantId, { itemType: body.status as 'asset' | 'department' | 'access', itemId: body.id, documentId: body.documentId }, session) });
    }
    if (body.action === 'deallocate') {
      if (!body.id) throw new ValidationError('An asset clearance item is required');
      return NextResponse.json({ clearance: await deallocateExitClearanceAsset(exitCaseId, tenantId, { clearanceAssetId: body.id, note: body.note }, session) });
    }
    if (!body.id || !body.status) throw new ValidationError('A clearance item and status are required');
    if (body.action === 'asset') return NextResponse.json({ item: await recordExitAssetRecovery(exitCaseId, tenantId, { clearanceAssetId: body.id, status: body.status as 'not_started' | 'in_progress' | 'blocked' | 'completed', note: body.note }, session) });
    if (body.action === 'department') return NextResponse.json({ item: await recordDepartmentClearance(exitCaseId, tenantId, { id: body.id, status: body.status as 'not_started' | 'in_progress' | 'blocked' | 'completed', note: body.note }, session) });
    if (body.action === 'access') return NextResponse.json({ item: await recordAccessDeprovision(exitCaseId, tenantId, { id: body.id, status: body.status as 'not_started' | 'in_progress' | 'blocked' | 'completed', note: body.note }, session) });
    throw new ValidationError('Unknown clearance action');
  } catch (error) { return toErrorResponse(error); }
}
