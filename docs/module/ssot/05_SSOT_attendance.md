# SSOT - attendance Module
## Status: Implemented (ESS Slice 1)

**Module:** `attendance`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_work-schedules.md`, `04_PRD.md`

## 1. Purpose
This module manages employee attendance days, explicit attendance login/logout actions, sessions, and breaks.

It owns:
- explicit attendance login
- explicit attendance logout
- attendance day records
- multiple attendance sessions per day
- multiple breaks per session
- employee attendance-correction requests and their review outcome
- attendance history retrieval
- ESS employee attendance entry surfaces
- current-session and current-break status needed for ESS banners and dashboard snippets

It does not own:
- app authentication
- leave approval workflow
- holiday configuration

## 2. Locked v1 Rules
- employee app sign-in does not automatically mark attendance
- employees must explicitly perform attendance login and attendance logout actions
- attendance business-day evaluation uses the timezone from the resolved work schedule
- multiple sessions per business day are supported
- multiple breaks per session are supported

## 3. Data Ownership

Primary tables:
- `attendance_days`
- `attendance_sessions`
- `attendance_breaks`
- `attendance_correction_requests`

Minimum `attendance_days` fields:
- `id`
- `tenant_id`
- `employee_id`
- `business_date`
- `business_date_key`
- `timezone`
- `work_schedule_id`
- `work_schedule_name`
- `work_schedule_source`
- `work_schedule_source_label`
- `work_schedule_assignment_id`
- `is_holiday`
- `holiday_id`
- `holiday_name`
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

Minimum `attendance_correction_requests` fields:
- `id`
- `tenant_id`
- `employee_id`
- `attendance_day_id`
- `attendance_session_id`
- `business_date_key`
- `original_snapshot`
- `requested_snapshot`
- `final_snapshot`
- `employee_reason`
- `hr_remarks`
- `status` (`pending`, `approved`, `rejected`)
- submitted and review actor/timestamp fields

## 4. Interface Contracts

Required behaviors:
- `markAttendanceLogin(employeeId, ctx)`
- `markAttendanceLogout(employeeId, ctx)`
- `startBreak(employeeId, ctx)`
- `endBreak(employeeId, ctx)`
- `getTodayAttendance(employeeId, ctx)`
- `listAttendanceHistory(employeeId, filters, ctx)`
- `resolveWorkScheduleForEmployee(employeeId, targetDate, ctx)`
- `resolveAttendanceTimezone(employeeId, targetDate, ctx)`
- `getCurrentAttendanceBannerState(employeeId, ctx)` or equivalent status payload derived from `getTodayAttendance` for shared ESS shell use
- `createEmployeeAttendanceCorrectionRequest(input, ctx)`
- `listReviewableAttendanceCorrectionRequests(filters, ctx)`
- `approveAttendanceCorrectionRequest(requestId, ctx)`
- `rejectAttendanceCorrectionRequest(requestId, input, ctx)`

Expected ESS surfaces:
- `/ess/attendance`
- attendance summary cards on `/ess`
- persistent break/status banner on shared ESS shell when the current employee has an active break
- `/ess/team-attendance` manager summary board
- tenant attendance export modal owns its own export-range and employee-selection state, and does not depend on the page search/filter controls
- `/app/attendance/corrections` tenant-admin review queue
- `/ess/team-attendance/corrections` direct-manager review queue

## 5. Business Rules
- only the authenticated employee may mark their own attendance in normal employee flows unless an admin correction flow is later added explicitly
- attendance login creates or reuses the attendance day for the employee's business date in the resolved schedule timezone
- if the latest session is still open, duplicate attendance login should be rejected or safely handled without creating overlapping active sessions
- attendance logout closes the active session only
- scheduled breaks marked `autoApplyOnLogout` are reviewed at logout only when their configured time range falls inside the attendance session
- a completed break with a positive duration satisfies the next eligible scheduled logout break by sequence, regardless of the actual break time; completed-break sequence, not time-window overlap, determines whether another scheduled break must be prompted
- an employee may apply a missing eligible scheduled break at logout or skip it with a recorded reason
- starting a break requires an active session with no active break
- ending a break requires an active break
- break durations and session/day calculations use UTC timestamps, but business date assignment uses the resolved schedule timezone
- attendance must resolve work schedule by target date, not by the employee's current schedule
- if no employee, department, or office assignment exists, attendance falls back to the tenant default schedule
- if no tenant default schedule exists, employee attendance marking must be blocked with a validation error
- schedule changes must be effective-dated so historical attendance continues to resolve against the schedule that was active on that attendance date
- attendance day rows snapshot the resolved schedule name, timezone, source, and holiday state for the business date so history remains understandable even after later assignment changes
- holiday awareness is informational in this slice: holidays are surfaced on the ESS attendance views and day snapshots, but attendance marking is still allowed when work happens on a holiday
- manager ESS views may summarize direct-report attendance, but they do not create or edit attendance on behalf of employees in this slice
- the shared ESS shell may display the current attendance state, including an active break banner, but the attendance module remains the source of truth for that state
- tenant attendance export defaults to all employees and allows optional explicit single- or multi-employee selection inside the export modal
- tenant attendance export must evaluate the selected employees independently from the page-level search, department, or status filters
- employees may submit a correction only after checkout for an existing attendance session; only one pending request may exist for an employee and attendance date
- tenant admins may review any tenant correction request; a reporting manager may review only a direct report request
- approval updates the requested session and its breaks as an auditable correction; rejection preserves the original attendance record and requires reviewer remarks
- correction submission notifies tenant admins and the employee's direct manager in-app; approval or rejection notifies the requesting employee in-app

## 6. Failure Cases
- login without valid employee context -> forbidden/unauthorized
- logout without active session -> conflict
- start break without active session -> conflict
- start break when break already active -> conflict
- end break without active break -> conflict
- attendance attempted without a resolvable work schedule -> validation error
- cross-tenant attendance access -> not found

## 7. Audit Requirements
Audit events required for:
- correction request submission
- correction request approval
- correction request rejection

Normal employee attendance self-actions may be logged operationally even if not fully audit-logged as admin actions.

## 8. Tests Required
- explicit attendance login creates a session for current tenant business date
- explicit logout closes active session
- same-day re-login creates a new session after logout
- multiple breaks per session are stored correctly
- duplicate active session creation is prevented
- attendance day calculation respects resolved schedule timezone
- historical attendance resolution respects effective-dated schedule assignment changes
- ESS dashboard and `/ess/attendance` show the same day state and business-date timezone
- shared ESS shell banner shows the current active break state consistently across `/ess` and nested ESS pages
- manager team attendance summary derives visibility from real direct reports only
- tenant attendance export modal can export all employees by default or a selected employee subset without relying on page filters
- a completed second break outside its configured scheduled window satisfies the second eligible logout break and does not prompt an additional break
- correction requests enforce a single pending request per employee and attendance date
- correction submission notifies tenant admins and the direct manager without duplicate delivery when the manager is also a tenant admin
- correction approval and rejection notify the requesting employee

## 9. SSOT Rule
Attendance code must keep authentication separate from attendance intent and must preserve normalized session and break storage.
