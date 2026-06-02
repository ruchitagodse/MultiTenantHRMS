import { AnnouncementAudienceType, AnnouncementType } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  announcementUtils,
  deleteAnnouncement,
  getAnnouncementById,
  updateAnnouncement
} from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

type RouteParams = {
  params: Promise<{
    announcementId: string;
  }>;
};

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const audienceInputSchema = z.object({
  audienceType: z.nativeEnum(AnnouncementAudienceType),
  departmentId: z.string().min(1).optional().nullable(),
  jobTitleId: z.string().min(1).optional().nullable(),
  managerEmployeeId: z.string().min(1).optional().nullable(),
  officeId: z.string().min(1).optional().nullable(),
  employeeId: z.string().min(1).optional().nullable()
});

const getAttachmentFiles = (formData: FormData) =>
  [...formData.entries()]
    .filter(
      ([key, value]) =>
        (key === 'attachments' || key === 'attachments[]') && value instanceof File
    )
    .map(([, value]) => value as File);

const readBoolean = (value: FormDataEntryValue | null, fallback: boolean) => {
  if (typeof value !== 'string') {
    return fallback;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return fallback;
};

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const { announcementId } = await params;
    const result = await getAnnouncementById(
      {
        tenantId: tenant.tenantId,
        announcementId
      },
      session
    );
    return NextResponse.json(result);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const { announcementId } = await params;
    const formData = await request.formData();

    const title = formData.get('title');
    const subject = formData.get('subject');
    const contentHtml = formData.get('contentHtml');
    const announcementType = formData.get('announcementType');
    const customTypeLabel = formData.get('customTypeLabel');
    const publishAt = formData.get('publishAt');
    const expiresAt = formData.get('expiresAt');
    const isActiveRaw = formData.get('isActive');
    const audiencesRaw = formData.get('audiences');
    const replaceAttachments = readBoolean(formData.get('replaceAttachments'), false);
    const clearBanner = readBoolean(formData.get('clearBanner'), false);
    const attachmentFiles = getAttachmentFiles(formData);
    const bannerFileEntry = formData.get('bannerImage');
    const bannerFile = bannerFileEntry instanceof File ? bannerFileEntry : null;

    if (attachmentFiles.length > 10) {
      throw new ValidationError('A maximum of 10 attachments is allowed');
    }

    let uploadedAttachments:
      | Array<{
          fileName: string;
          fileUrl: string;
          storagePath: string;
          mimeType: string | null;
          fileSizeBytes: number;
        }>
      | undefined;

    if (replaceAttachments) {
      uploadedAttachments = [];
      const bucket = getFirebaseAdminStorage().bucket();
      for (let index = 0; index < attachmentFiles.length; index += 1) {
        const fileEntry = attachmentFiles[index];
        if (fileEntry.size <= 0) {
          throw new ValidationError('Uploaded attachment is empty');
        }
        if (fileEntry.size > announcementUtils.MAX_ATTACHMENT_SIZE_BYTES) {
          throw new ValidationError('Attachment size exceeds 10 MB limit');
        }
        if (
          fileEntry.type &&
          !announcementUtils.ALLOWED_ATTACHMENT_TYPES.has(fileEntry.type)
        ) {
          throw new ValidationError('Unsupported attachment type');
        }

        const attachmentIndex = String(index + 1);
        const originalName = fileEntry.name || `announcement-attachment-${attachmentIndex}`;
        const safeName =
          sanitizeFileName(originalName) || `announcement-attachment-${attachmentIndex}`;
        const storagePath = `tenants/${tenant.tenantId}/announcements/attachments/${String(Date.now())}-${attachmentIndex}-${safeName}`;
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
    }

    let bannerImageUrl: string | null | undefined;
    let bannerStoragePath: string | null | undefined;

    if (clearBanner) {
      bannerImageUrl = null;
      bannerStoragePath = null;
    } else if (bannerFile) {
      if (bannerFile.size <= 0) {
        throw new ValidationError('Uploaded banner image is empty');
      }
      if (bannerFile.size > announcementUtils.MAX_BANNER_SIZE_BYTES) {
        throw new ValidationError('Banner image exceeds 8 MB size limit');
      }
      if (
        bannerFile.type &&
        !announcementUtils.ALLOWED_BANNER_TYPES.has(bannerFile.type)
      ) {
        throw new ValidationError('Unsupported banner image type');
      }

      const bucket = getFirebaseAdminStorage().bucket();
      const safeName = sanitizeFileName(bannerFile.name || 'announcement-banner');
      bannerStoragePath = `tenants/${tenant.tenantId}/announcements/banners/${String(Date.now())}-${safeName || 'announcement-banner'}`;
      const buffer = Buffer.from(await bannerFile.arrayBuffer());
      const storageFile = bucket.file(bannerStoragePath);

      await storageFile.save(buffer, {
        resumable: false,
        metadata: {
          contentType: bannerFile.type || 'application/octet-stream'
        }
      });

      const [fileUrl] = await storageFile.getSignedUrl({
        action: 'read',
        expires: '03-01-2500'
      });
      bannerImageUrl = fileUrl;
    }

    const audiences =
      typeof audiencesRaw === 'string' && audiencesRaw.trim().length > 0
        ? (() => {
            const parsedAudiences = JSON.parse(audiencesRaw) as unknown;
            const audiencesResult = z.array(audienceInputSchema).safeParse(parsedAudiences);

            if (!audiencesResult.success) {
              throw new ValidationError('Invalid audiences payload');
            }

            return audiencesResult.data;
          })()
        : undefined;

    const announcement = await updateAnnouncement(
      {
        announcementId,
        tenantId: tenant.tenantId,
        title: typeof title === 'string' && title.trim().length > 0 ? title : undefined,
        subject:
          typeof subject === 'string' && subject.trim().length > 0 ? subject : undefined,
        contentHtml:
          typeof contentHtml === 'string' && contentHtml.trim().length > 0
            ? contentHtml
            : undefined,
        announcementType:
          typeof announcementType === 'string' && announcementType.trim().length > 0
            ? (announcementType as AnnouncementType)
            : undefined,
        customTypeLabel:
          typeof customTypeLabel === 'string' ? customTypeLabel : undefined,
        publishAt:
          typeof publishAt === 'string'
            ? publishAt.trim().length > 0
              ? publishAt
              : null
            : undefined,
        expiresAt:
          typeof expiresAt === 'string'
            ? expiresAt.trim().length > 0
              ? expiresAt
              : null
            : undefined,
        isActive:
          typeof isActiveRaw === 'string'
            ? isActiveRaw === 'true'
            : undefined,
        audiences,
        attachments: uploadedAttachments,
        bannerImageUrl,
        bannerStoragePath
      },
      session
    );

    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });
    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }
    const { announcementId } = await params;
    const announcement = await deleteAnnouncement(
      {
        tenantId: tenant.tenantId,
        announcementId
      },
      session
    );
    return NextResponse.json({ announcement });
  } catch (error) {
    return toErrorResponse(error);
  }
}
