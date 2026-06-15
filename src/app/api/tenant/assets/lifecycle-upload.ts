import { getFirebaseAdminStorage } from '@/modules/auth-session/firebase-admin';
import { ValidationError } from '@/shared/errors';

export const MAX_LIFECYCLE_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_LIFECYCLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type UploadedLifecycleImage = {
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
};

type UploadLifecycleImagesOptions = {
  formData: FormData;
  tenantId: string;
  assetId: string;
  storageScope: 'status' | 'maintenance' | 'disposal';
  fieldName?: string;
};

const sanitizeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .toLowerCase();

export const getLifecycleImageFiles = (formData: FormData, fieldName = 'images') =>
  [...formData.entries()]
    .filter(([key, value]) => (key === fieldName || key === `${fieldName}[]`) && value instanceof File)
    .map(([, value]) => value as File);

export const uploadLifecycleImages = async ({
  formData,
  tenantId,
  assetId,
  storageScope,
  fieldName = 'images'
}: UploadLifecycleImagesOptions): Promise<UploadedLifecycleImage[]> => {
  const imageFiles = getLifecycleImageFiles(formData, fieldName);

  if (imageFiles.length > 10) {
    throw new ValidationError('A maximum of 10 images is allowed');
  }

  const bucket = getFirebaseAdminStorage().bucket();
  const uploadedImages: UploadedLifecycleImage[] = [];

  for (let index = 0; index < imageFiles.length; index += 1) {
    const fileEntry = imageFiles[index];

    if (fileEntry.size <= 0) {
      throw new ValidationError('Uploaded image is empty');
    }

    if (fileEntry.size > MAX_LIFECYCLE_IMAGE_SIZE_BYTES) {
      throw new ValidationError('Image size exceeds 10 MB limit');
    }

    if (!ALLOWED_LIFECYCLE_IMAGE_TYPES.has(fileEntry.type)) {
      throw new ValidationError('Only JPG, PNG, and WEBP images are allowed');
    }

    const imageIndex = String(index + 1);
    const originalName = fileEntry.name || `${storageScope}-image-${imageIndex}`;
    const safeName = sanitizeFileName(originalName) || `${storageScope}-image-${imageIndex}`;
    const storagePath = `tenants/${tenantId}/assets/${assetId}/lifecycle/${storageScope}/${String(Date.now())}-${imageIndex}-${safeName}`;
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
