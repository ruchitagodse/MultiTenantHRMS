export type AttendanceAuditEntityType =
  | 'attendance_day'
  | 'attendance_session'
  | 'attendance_break'
  | 'attendance_correction_request'
  | 'membership';

export const DEVICE_ACCESS_AUDIT_ACTIONS = [
  'device_access_policy_updated',
  'attendance_device_policy_updated',
  'attendance_device_action_denied'
] as const;

export const TENANT_ATTENDANCE_AUDIT_ACTIONS = [
  'check_in',
  'check_out',
  'break_start',
  'break_end',
  'session_create',
  'session_update',
  'session_cancel',
  'work_mode_update',
  'break_create',
  'break_update',
  'correction_request_submit',
  'correction_request_approve',
  'correction_request_reject',
  ...DEVICE_ACCESS_AUDIT_ACTIONS
] as const;

export type TenantAttendanceAuditAction = (typeof TENANT_ATTENDANCE_AUDIT_ACTIONS)[number];

export const tenantAttendanceAuditActionLabels: Record<TenantAttendanceAuditAction, string> = {
  check_in: 'Employee checked in',
  check_out: 'Employee checked out',
  break_start: 'Employee break started',
  break_end: 'Employee break ended',
  session_create: 'Session created',
  session_update: 'Session corrected',
  session_cancel: 'Attendance cancelled',
  work_mode_update: 'Work mode updated',
  break_create: 'Break created',
  break_update: 'Break corrected',
  correction_request_submit: 'Correction submitted',
  correction_request_approve: 'Correction approved',
  correction_request_reject: 'Correction rejected',
  device_access_policy_updated: 'Device access changed',
  attendance_device_policy_updated: 'Attendance device restrictions changed',
  attendance_device_action_denied: 'Restricted attendance action denied'
};

export type TenantAttendanceAuditEvent = {
  id: string;
  createdAt: Date;
  action: TenantAttendanceAuditAction;
  entityType: AttendanceAuditEntityType;
  entityId: string;
  summary: string;
  actorUserId: string;
  actorDisplayName: string | null;
  actorEmail: string | null;
  actorMembershipId: string | null;
  actorRole: string | null;
  correlationId: string | null;
  requestMethod: string | null;
  requestPath: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  beforeData: unknown;
  afterData: unknown;
  metadata: unknown;
  businessDateKey: string | null;
  employeeId: string | null;
  employeeDisplayName: string | null;
  employeeCode: string | null;
  sessionId: string | null;
  breakId: string | null;
};
