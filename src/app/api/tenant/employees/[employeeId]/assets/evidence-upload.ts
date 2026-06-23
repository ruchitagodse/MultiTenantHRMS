import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { ValidationError } from '@/shared/errors';

export const MAX_EMPLOYEE_ASSET_EVIDENCE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EMPLOYEE_ASSET_EVIDENCE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp'
]);

export type UploadedEmployeeAssetEvidenceImage = {
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
};

type UploadEmployeeAssetEvidenceOptions = {
  formData: FormData;
  tenantId: string;
  employeeId: string;
  storageReferenceId: string;
  scope: 'allocation' | 'return' | 'replacement-return' | 'replacement-handover';
  fieldName?: string;
};

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

export const getEmployeeAssetEvidenceFiles = (formData: FormData, fieldName = 'evidence') =>
  [...formData.entries()]
    .filter(
      ([key, value]) =>
        (key === fieldName || key === `${fieldName}[]`) && value instanceof File
    )
    .map(([, value]) => value as File);

export const uploadEmployeeAssetEvidenceImages = async ({
  formData,
  tenantId,
  employeeId,
  storageReferenceId,
  scope,
  fieldName = 'evidence'
}: UploadEmployeeAssetEvidenceOptions): Promise<UploadedEmployeeAssetEvidenceImage[]> => {
  const imageFiles = getEmployeeAssetEvidenceFiles(formData, fieldName);

  if (imageFiles.length > 10) {
    throw new ValidationError('A maximum of 10 evidence images is allowed');
  }

  const bucket = getFirebaseAdminStorage().bucket();
  const uploadedImages: UploadedEmployeeAssetEvidenceImage[] = [];

  for (let index = 0; index < imageFiles.length; index += 1) {
    const fileEntry = imageFiles[index];

    if (fileEntry.size <= 0) {
      throw new ValidationError('Uploaded evidence image is empty');
    }

    if (fileEntry.size > MAX_EMPLOYEE_ASSET_EVIDENCE_SIZE_BYTES) {
      throw new ValidationError('Evidence image size exceeds 10 MB limit');
    }

    if (!ALLOWED_EMPLOYEE_ASSET_EVIDENCE_TYPES.has(fileEntry.type)) {
      throw new ValidationError('Only JPG, PNG, and WEBP evidence images are allowed');
    }

    const imageIndex = String(index + 1);
    const originalName = fileEntry.name || `evidence-image-${imageIndex}`;
    const safeName = sanitizeFileName(originalName) || `evidence-image-${imageIndex}`;
    const storagePath = `tenants/${tenantId}/employees/${employeeId}/asset-evidence/${storageReferenceId}/${scope}/${String(Date.now())}-${imageIndex}-${safeName}`;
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

    uploadedImages.push({
      fileName: originalName,
      fileUrl,
      storagePath,
      mimeType: fileEntry.type || null,
      fileSizeBytes: fileEntry.size
    });
  }

  return uploadedImages;
};

export const deleteEmployeeAssetEvidenceImages = async (storagePaths: string[]) => {
  if (storagePaths.length === 0) {
    return;
  }

  const bucket = getFirebaseAdminStorage().bucket();
  await Promise.all(
    storagePaths.map(async (storagePath) => {
      await bucket.file(storagePath).delete({
        ignoreNotFound: true
      });
    })
  );
};
