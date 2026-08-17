import { NextRequest, NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { getExitDocumentReadiness, issueExitDocument, uploadExitDocument, generateExitDocument, archiveExitDocument, deleteExitDocument } from '@/modules/exit-documents';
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
    return NextResponse.json(await getExitDocumentReadiness(exitCaseId, tenantId, session));
  } catch (error) { return toErrorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { session, tenantId, exitCaseId } = await context(request, params);
    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const formData = await request.formData();
      const documentType = formData.get('documentType');
      const file = formData.get('file');
      if (typeof documentType !== 'string' || !(file instanceof File)) throw new ValidationError('Document type and file are required');
      return NextResponse.json({ document: await uploadExitDocument(exitCaseId, tenantId, documentType, file, session) });
    }
    const body = await request.json() as { action?: string; documentType?: string };
    if (!body.documentType) throw new ValidationError('Document type is required');
    if (body.action === 'issue') return NextResponse.json({ document: await issueExitDocument(exitCaseId, tenantId, body.documentType, session) });
    if (body.action === 'generate') return NextResponse.json({ document: await generateExitDocument(exitCaseId, tenantId, body.documentType, session) });
    if (body.action === 'archive') return NextResponse.json({ document: await archiveExitDocument(exitCaseId, tenantId, body.documentType, session) });
    if (body.action === 'delete') return NextResponse.json({ document: await deleteExitDocument(exitCaseId, tenantId, body.documentType, session) });
    throw new ValidationError('Unknown document action');
  } catch (error) { return toErrorResponse(error); }
}
