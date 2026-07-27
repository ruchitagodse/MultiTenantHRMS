export const DOCUMENT_UPLOAD_MAX_SIZE_BYTES = 25 * 1024 * 1024;
export const DOCUMENT_UPLOAD_MAX_SIZE_LABEL = '25 MB';
export const DOCUMENT_UPLOAD_ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
]);
export const DOCUMENT_UPLOAD_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp';
export const DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL = 'PDF, JPG, PNG, or WebP';

export const getDocumentUploadValidationError = (file: {
  size: number;
  type: string;
}) => {
  if (file.size <= 0) {
    return 'The selected file is empty.';
  }

  if (file.size > DOCUMENT_UPLOAD_MAX_SIZE_BYTES) {
    return `File size must be ${DOCUMENT_UPLOAD_MAX_SIZE_LABEL} or less.`;
  }

  if (!DOCUMENT_UPLOAD_ALLOWED_MIME_TYPES.has(file.type)) {
    return `Only ${DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL} files are allowed.`;
  }

  return null;
};
