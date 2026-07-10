export const AUDIT_MODULE_LABELS = {
  attendance: 'Attendance',
  scrum: 'Scrum',
  assets: 'Assets',
  leave: 'Leave',
  payroll: 'Payroll',
  documents: 'Documents',
  notifications: 'Notifications',
  general: 'General'
} as const;

export type AuditModuleKey = keyof typeof AUDIT_MODULE_LABELS;

export const AUDIT_TABLE_COLUMNS = [
  { key: 'occurredAt', label: 'Time' },
  { key: 'module', label: 'Module' },
  { key: 'action', label: 'Action' },
  { key: 'subject', label: 'Subject' },
  { key: 'actor', label: 'Changed by' },
  { key: 'summary', label: 'Summary' }
] as const;

export type AuditTableColumnKey = (typeof AUDIT_TABLE_COLUMNS)[number]['key'];

export const AUDIT_DRAWER_SECTIONS = [
  { key: 'summary', label: 'Change summary' },
  { key: 'businessContext', label: 'Business context' },
  { key: 'requestContext', label: 'Request context' },
  { key: 'before', label: 'Before' },
  { key: 'after', label: 'After' },
  { key: 'metadata', label: 'Metadata' }
] as const;

export type AuditDrawerSectionKey = (typeof AUDIT_DRAWER_SECTIONS)[number]['key'];

export const AUDIT_SAFE_METADATA_KEYS = [
  'businessDateKey',
  'attendanceDayId',
  'sessionId',
  'breakId',
  'employeeId',
  'employeeDisplayName',
  'employeeCode',
  'correlationId',
  'requestMethod',
  'requestPath',
  'ipAddress',
  'userAgent'
] as const;

export type AuditSafeMetadataKey = (typeof AUDIT_SAFE_METADATA_KEYS)[number];

export const AUDIT_REQUEST_CONTEXT_KEYS = [
  'correlationId',
  'requestMethod',
  'requestPath',
  'ipAddress',
  'userAgent'
] as const;

export type AuditRequestContextKey = (typeof AUDIT_REQUEST_CONTEXT_KEYS)[number];

export const AUDIT_SECURITY_LABELS: Record<AuditRequestContextKey, string> = {
  correlationId: 'Correlation ID',
  requestMethod: 'Request method',
  requestPath: 'Request path',
  ipAddress: 'IP address',
  userAgent: 'Device / browser'
};

