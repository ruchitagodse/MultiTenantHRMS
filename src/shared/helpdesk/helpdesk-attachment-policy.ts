export const HELPDESK_MAX_ATTACHMENTS = 10;
export const HELPDESK_MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
export const HELPDESK_MAX_ATTACHMENT_SIZE_LABEL = '10 MB';
export const HELPDESK_ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);
export const HELPDESK_ATTACHMENT_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.txt,.docx';
export const HELPDESK_ALLOWED_ATTACHMENT_TYPES_LABEL =
  'PDF, JPG, PNG, WebP, TXT, or DOCX';

export const getHelpdeskAttachmentValidationError = (
  files: Array<{ size: number; type: string }>
) => {
  if (files.length > HELPDESK_MAX_ATTACHMENTS) {
    return `You can attach up to ${String(HELPDESK_MAX_ATTACHMENTS)} files.`;
  }

  const invalidSize = files.find((file) => file.size <= 0 || file.size > HELPDESK_MAX_ATTACHMENT_SIZE_BYTES);
  if (invalidSize) {
    return `Each attachment must be greater than zero and ${HELPDESK_MAX_ATTACHMENT_SIZE_LABEL} or less.`;
  }

  const invalidType = files.find((file) => !file.type || !HELPDESK_ALLOWED_ATTACHMENT_TYPES.has(file.type));
  if (invalidType) {
    return `Only ${HELPDESK_ALLOWED_ATTACHMENT_TYPES_LABEL} files are allowed.`;
  }

  return null;
};
