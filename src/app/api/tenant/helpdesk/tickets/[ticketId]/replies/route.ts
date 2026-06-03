import { NextRequest, NextResponse } from 'next/server';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { addHelpdeskTicketReply, helpdeskUtils } from '@/modules/helpdesk';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    ticketId: string;
  }>;
};

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const getAttachmentFiles = (formData: FormData) =>
  [...formData.entries()]
    .filter(
      ([key, value]) =>
        (key === 'attachments' || key === 'attachments[]') && value instanceof File
    )
    .map(([, value]) => value as File);

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const message = formData.get('message');
    const attachmentFiles = getAttachmentFiles(formData);
    const { ticketId } = await params;

    if (attachmentFiles.length > 10) {
      throw new ValidationError('A maximum of 10 attachments is allowed');
    }

    const bucket = getFirebaseAdminStorage().bucket();
    const uploadedAttachments: Array<{
      fileName: string;
      fileUrl: string;
      storagePath: string;
      mimeType: string | null;
      fileSizeBytes: number;
    }> = [];

    for (let index = 0; index < attachmentFiles.length; index += 1) {
      const fileEntry = attachmentFiles[index];
      if (fileEntry.size <= 0) {
        throw new ValidationError('Uploaded attachment is empty');
      }

      if (fileEntry.size > helpdeskUtils.MAX_ATTACHMENT_SIZE_BYTES) {
        throw new ValidationError('Attachment size exceeds 10 MB limit');
      }

      if (
        fileEntry.type &&
        !helpdeskUtils.ALLOWED_ATTACHMENT_TYPES.has(fileEntry.type)
      ) {
        throw new ValidationError('Unsupported attachment type');
      }

      const attachmentIndex = String(index + 1);
      const originalName = fileEntry.name || `reply-attachment-${attachmentIndex}`;
      const safeName =
        sanitizeFileName(originalName) || `reply-attachment-${attachmentIndex}`;
      const storagePath = `tenants/${tenant.tenantId}/helpdesk/${String(Date.now())}-${attachmentIndex}-${safeName}`;
      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      const storageFile = bucket.file(storagePath);

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: fileEntry.type || 'application/octet-stream'
        }
      });

      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: '03-01-2500'
      });

      uploadedAttachments.push({
        fileName: originalName,
        fileUrl,
        storagePath,
        mimeType: fileEntry.type || null,
        fileSizeBytes: fileEntry.size
      });
    }

    const ticket = await addHelpdeskTicketReply(
      {
        ticketId,
        tenantId: tenant.tenantId,
        message: typeof message === 'string' ? message : '',
        attachments: uploadedAttachments
      },
      session
    );

    return NextResponse.json({ ticket });
  } catch (error) {
    return toErrorResponse(error);
  }
}
