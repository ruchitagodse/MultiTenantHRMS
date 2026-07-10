import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { importVendorCsv, previewVendorImportCsv } from '@/modules/vendor-import';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ForbiddenError, ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const getFileBufferFromFormData = async (request: NextRequest) => {
  const formData = await request.formData();
  const file = formData.get('file');
  const mode = formData.get('mode') === 'commit' ? 'commit' : 'preview';

  if (!(file instanceof File)) {
    throw new ValidationError('CSV file is required');
  }

  return {
    fileBuffer: Buffer.from(await file.arrayBuffer()),
    mode
  };
};

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    if (session.role !== 'tenant_admin') {
      throw new ForbiddenError('Tenant admin session required for vendor import');
    }

    const { fileBuffer, mode } = await getFileBufferFromFormData(request);

    if (mode === 'commit') {
      const result = await importVendorCsv({
        tenantId: tenant.tenantId,
        fileBuffer,
        session
      });

      return NextResponse.json({
        preview: result,
        importedRows: result.importedRows
      });
    }

    const preview = await previewVendorImportCsv({
      tenantId: tenant.tenantId,
      fileBuffer
    });

    return NextResponse.json({ preview: preview.preview });
  } catch (error) {
    return toErrorResponse(error);
  }
}
