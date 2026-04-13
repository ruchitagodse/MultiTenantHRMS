# SSOT - attendance Module
## Status: Draft

**Module:** `attendance`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `04_PRD.md`

## 1. Purpose
This module manages employee attendance days, explicit attendance login/logout actions, sessions, and breaks.

It owns:
- explicit attendance login
- explicit attendance logout
- attendance day records
- multiple attendance sessions per day
- multiple breaks per session
- attendance history retrieval

It does not own:
- app authentication
- leave approval workflow
- holiday configuration

## 2. Locked v1 Rules
- employee app sign-in does not automatically mark attendance
- employees must explicitly perform attendance login and attendance logout actions
- attendance business-day evaluation uses tenant default timezone
- multiple sessions per business day are supported
- multiple breaks per session are supported

## 3. Data Ownership

Primary tables:
- `attendance_days`
- `attendance_sessions`
- `attendance_breaks`

Minimum `attendance_days` fields:
- `id`
- `tenant_id`
- `employee_id`
- `business_date`
- `created_at`
- `updated_at`

Minimum `attendance_sessions` fields:
- `id`
- `attendance_day_id`
- `login_at`
- `logout_at`
- `created_at`
- `updated_at`

Minimum `attendance_breaks` fields:
- `id`
- `attendance_session_id`
- `break_start_at`
- `break_end_at`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `markAttendanceLogin(employeeId, ctx)`
- `markAttendanceLogout(employeeId, ctx)`
- `startBreak(employeeId, ctx)`
- `endBreak(employeeId, ctx)`
- `getTodayAttendance(employeeId, ctx)`
- `listAttendanceHistory(employeeId, filters, ctx)`

## 5. Business Rules
- only the authenticated employee may mark their own attendance in normal employee flows unless an admin correction flow is later added explicitly
- attendance login creates or reuses the attendance day for the employee’s business date in tenant timezone
- if the latest session is still open, duplicate attendance login should be rejected or safely handled without creating overlapping active sessions
- attendance logout closes the active session only
- starting a break requires an active session with no active break
- ending a break requires an active break
- break durations and session/day calculations use UTC timestamps, but business date assignment uses tenant default timezone

## 6. Failure Cases
- login without valid employee context -> forbidden/unauthorized
- logout without active session -> conflict
- start break without active session -> conflict
- start break when break already active -> conflict
- end break without active break -> conflict
- cross-tenant attendance access -> not found

## 7. Audit Requirements
Audit events required for:
- admin attendance corrections if introduced

Normal employee attendance self-actions may be logged operationally even if not fully audit-logged as admin actions.

## 8. Tests Required
- explicit attendance login creates a session for current tenant business date
- explicit logout closes active session
- same-day re-login creates a new session after logout
- multiple breaks per session are stored correctly
- duplicate active session creation is prevented
- attendance day calculation respects tenant default timezone

## 9. SSOT Rule
Attendance code must keep authentication separate from attendance intent and must preserve normalized session and break storage.
