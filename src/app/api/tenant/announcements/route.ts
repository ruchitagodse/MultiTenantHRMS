import { AnnouncementAudienceType, AnnouncementStatus, AnnouncementType } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertTenantSession,
  getCurrentSessionFromRequest
} from '@/modules/auth-session';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import {
  announcementUtils,
  createAnnouncement,
  listAnnouncements
} from '@/modules/announcements';
import { getTenantContextFromRequest } from '@/modules/tenant-resolution';
import { ValidationError } from '@/shared/errors';
import { toErrorResponse } from '@/shared/http/error-response';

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

const parseStatus = (value: string | null): AnnouncementStatus | undefined => {
  if (!value) {
    return undefined;
  }
  const candidates = Object.values(AnnouncementStatus);
  return candidates.includes(value as AnnouncementStatus)
    ? (value as AnnouncementStatus)
    : undefined;
};

const parseType = (value: string | null): AnnouncementType | undefined => {
  if (!value) {
    return undefined;
  }
  const candidates = Object.values(AnnouncementType);
  return candidates.includes(value as AnnouncementType)
    ? (value as AnnouncementType)
    : undefined;
};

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

export async function GET(request: NextRequest) {
  try {
    const session = assertTenantSession(await getCurrentSessionFromRequest(request));
    const tenant = await getTenantContextFromRequest(request, { allowDraft: true });

    if (!tenant) {
      throw new ValidationError('Tenant context is required');
    }

    const { searchParams } = request.nextUrl;
    const result = await listAnnouncements(
      {
        tenantId: tenant.tenantId,
        search: searchParams.get('search') ?? undefined,
        status: parseStatus(searchParams.get('status')),
        announcementType: parseType(searchParams.get('announcementType')),
        isActive:
          searchParams.get('isActive') === null
            ? undefined
            : searchParams.get('isActive') === 'true',
        page: Number(searchParams.get('page') ?? '1'),
        pageSize: Number(searchParams.get('pageSize') ?? '12')
      },
      session
    );

    return NextResponse.json(result);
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
    const title = formData.get('title');
    const subject = formData.get('subject');
    const contentHtml = formData.get('contentHtml');
    const announcementType = formData.get('announcementType');
    const status = formData.get('status');
    const customTypeLabel = formData.get('customTypeLabel');
    const publishAt = formData.get('publishAt');
    const expiresAt = formData.get('expiresAt');
    const isActive = readBoolean(formData.get('isActive'), true);
    const audiencesRaw = formData.get('audiences');
    const attachmentFiles = getAttachmentFiles(formData);
    const bannerFileEntry = formData.get('bannerImage');
    const bannerFile = bannerFileEntry instanceof File ? bannerFileEntry : null;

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

    let bannerImageUrl: string | null = null;
    let bannerStoragePath: string | null = null;
    if (bannerFile) {
      if (bannerFile.size <= 0) {
        throw new ValidationError('Uploaded banner image is empty');
      }
      if (bannerFile.size > announcementUtils.MAX_BANNER_SIZE_BYTES) {
        throw new ValidationError('Banner image exceeds 8 MB size limit');
      }
      if (bannerFile.type && !announcementUtils.ALLOWED_BANNER_TYPES.has(bannerFile.type)) {
        throw new ValidationError('Unsupported banner image type');
      }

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
        : [];

    const announcement = await createAnnouncement(
      {
        tenantId: tenant.tenantId,
        title: typeof title === 'string' ? title : '',
        subject: typeof subject === 'string' ? subject : '',
        contentHtml: typeof contentHtml === 'string' ? contentHtml : '',
        announcementType: typeof announcementType === 'string' ? (announcementType as AnnouncementType) : AnnouncementType.general,
        customTypeLabel: typeof customTypeLabel === 'string' ? customTypeLabel : null,
        publishAt: typeof publishAt === 'string' && publishAt.trim().length > 0 ? publishAt : null,
        expiresAt: typeof expiresAt === 'string' && expiresAt.trim().length > 0 ? expiresAt : null,
        isActive,
        status:
          typeof status === 'string' && status.trim().length > 0
            ? (status as AnnouncementStatus)
            : AnnouncementStatus.draft,
        audiences,
        attachments: uploadedAttachments,
        bannerImageUrl,
        bannerStoragePath
      },
      session
    );

    return NextResponse.json({ announcement }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
