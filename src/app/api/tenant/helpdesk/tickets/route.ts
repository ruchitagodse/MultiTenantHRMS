import { HelpdeskPriority, HelpdeskStatus } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  createHelpdeskTicket,
  helpdeskUtils,
  listHelpdeskTickets
} from '@/modules/helpdesk';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const parsePriority = (value: FormDataEntryValue | null) => {
  if (typeof value !== 'string' || !value.trim()) {
    return HelpdeskPriority.medium;
  }

  if (
    value === HelpdeskPriority.low ||
    value === HelpdeskPriority.medium ||
    value === HelpdeskPriority.high ||
    value === HelpdeskPriority.critical
  ) {
    return value;
  }

  throw new ValidationError('Invalid helpdesk priority');
};

const getAttachmentFiles = (formData: FormData) =>
  [...formData.entries()]
    .filter(
      ([key, value]) =>
        (key === 'attachments' || key === 'attachments[]') && value instanceof File
    )
    .map(([, value]) => value as File);

const helpdeskStatusSchema = z.nativeEnum(HelpdeskStatus);
const helpdeskPrioritySchema = z.nativeEnum(HelpdeskPriority);

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const viewParam = request.nextUrl.searchParams.get('view');
    const view =
      viewParam === 'all' || viewParam === 'team' || viewParam === 'own'
        ? viewParam
        : session.role === 'tenant_admin'
          ? 'all'
          : 'own';
    const statusParam = request.nextUrl.searchParams.get('status');
    const priorityParam = request.nextUrl.searchParams.get('priority');
    const parsedStatus = helpdeskStatusSchema.safeParse(statusParam);
    const parsedPriority = helpdeskPrioritySchema.safeParse(priorityParam);

    const payload = await listHelpdeskTickets(
      {
        tenantId: tenant.tenantId,
        view,
        search: request.nextUrl.searchParams.get('search') ?? undefined,
        status: parsedStatus.success ? parsedStatus.data : undefined,
        priority: parsedPriority.success ? parsedPriority.data : undefined,
        categoryId: request.nextUrl.searchParams.get('categoryId') ?? undefined,
        dateFrom: request.nextUrl.searchParams.get('dateFrom') ?? undefined,
        dateTo: request.nextUrl.searchParams.get('dateTo') ?? undefined
      },
      session
    );

    return NextResponse.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const formData = await request.formData();
    const categoryId = formData.get('categoryId');
    const subject = formData.get('subject');
    const message = formData.get('message');
    const priority = parsePriority(formData.get('priority'));
    const notifyLineManagerValue = formData.get('notifyLineManager');
    const notifyLineManager =
      typeof notifyLineManagerValue === 'string'
        ? notifyLineManagerValue === 'true'
        : Boolean(notifyLineManagerValue);
    const attachmentFiles = getAttachmentFiles(formData);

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
      const originalName = fileEntry.name || `attachment-${attachmentIndex}`;
      const safeName = sanitizeFileName(originalName) || `attachment-${attachmentIndex}`;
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

    const ticket = await createHelpdeskTicket(
      {
        tenantId: tenant.tenantId,
        categoryId: typeof categoryId === 'string' ? categoryId : '',
        priority,
        subject: typeof subject === 'string' ? subject : '',
        message: typeof message === 'string' ? message : '',
        notifyLineManager,
        attachments: uploadedAttachments
      },
      session
    );

    return NextResponse.json({ ticket }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
