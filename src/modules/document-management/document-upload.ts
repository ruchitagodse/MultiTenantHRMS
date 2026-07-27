import { randomUUID } from 'node:crypto';
import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { ValidationError } from '@/shared/errors';
import {
  getDocumentUploadValidationError
} from '@/shared/documents/document-upload-policy';

export type UploadedDocumentFile = {
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
};

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

const normalizeScope = (scope: string) =>
  scope
    .split('/')
    .map((segment) => segment.trim().replace(/[^a-zA-Z0-9._-]/g, ''))
    .filter(Boolean)
    .join('/');

const hasExpectedFileSignature = (mimeType: string, buffer: Buffer) => {
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }

  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }

  return false;
};

export const uploadDocumentFile = async (input: {
  tenantId: string;
  scope: string;
  file: File;
  fallbackName?: string;
}): Promise<UploadedDocumentFile> => {
  const validationError = getDocumentUploadValidationError(input.file);

  if (validationError) {
    throw new ValidationError(
      validationError
    );
  }

  const originalName = input.file.name || input.fallbackName || 'document';
  const safeName = sanitizeFileName(originalName) || input.fallbackName || 'document';
  const storagePath = [
    'tenants',
    input.tenantId,
    normalizeScope(input.scope),
    `${randomUUID()}-${safeName}`
  ]
    .filter(Boolean)
    .join('/');
  const buffer = Buffer.from(await input.file.arrayBuffer());

  if (!hasExpectedFileSignature(input.file.type, buffer)) {
    throw new ValidationError('File content does not match the selected document type');
  }

  const storageFile = getFirebaseAdminStorage().bucket().file(storagePath);

  await storageFile.save(buffer, {
    resumable: false,
    metadata: {
      contentType: input.file.type || 'application/octet-stream'
    }
  });

  const [fileUrl] = await storageFile.getSignedUrl({
    action: 'read',
    expires: '03-01-2500'
  });

  return {
    fileName: originalName,
    fileUrl,
    storagePath,
    mimeType: input.file.type || null,
    fileSizeBytes: input.file.size
  };
};

export const uploadDocumentFiles = async (
  input: Omit<Parameters<typeof uploadDocumentFile>[0], 'file'> & { files: File[] }
) => Promise.all(input.files.map((file) => uploadDocumentFile({ ...input, file })));
