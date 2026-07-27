import { NextRequest, NextResponse } from 'next/server';
import { uploadDocumentFile } from '@/modules/document-management';
import { assertTenantSession, getCurrentSessionFromRequest } from '@/modules/auth-session';
import { prisma } from '@/shared/db/prisma';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request);

    if (!tenant || tenant.tenantId !== session.tenantId) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new ValidationError('Attachment file is required');
    }

    const uploaded = await uploadDocumentFile({
      tenantId: tenant.tenantId,
      scope: 'performance-attachments',
      file,
      fallbackName: 'performance-attachment'
    });
    const title = file.name || 'Performance attachment';

    const document = await prisma.$transaction(async (transaction) => {
      const created = await transaction.tenantDocument.create({
        data: {
          tenantId: tenant.tenantId,
          title,
          fileName: uploaded.fileName,
          fileUrl: uploaded.fileUrl,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          visibleToEmployee: true,
          createdByMembershipId: session.membershipId
        }
      });

      await transaction.tenantDocumentVersion.create({
        data: {
          tenantId: tenant.tenantId,
          tenantDocumentId: created.id,
          versionNumber: 1,
          title,
          fileName: uploaded.fileName,
          fileUrl: uploaded.fileUrl,
          storagePath: uploaded.storagePath,
          mimeType: uploaded.mimeType,
          fileSizeBytes: uploaded.fileSizeBytes,
          visibleToEmployee: true,
          createdByMembershipId: session.membershipId
        }
      });

      return created;
    });

    return NextResponse.json({
      attachment: {
        id: document.id,
        fileName: document.fileName,
        fileUrl: document.fileUrl,
        fileSizeBytes: document.fileSizeBytes
      }
    }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
