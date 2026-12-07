# SSOT - attendance Module
## Status: Implemented; credited-hours, late-mark, audit, correction, and ESS rules aligned with code

**Module:** `attendance`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_work-schedules.md`, `04_PRD.md`

## 1. Purpose
This module manages employee attendance days, explicit attendance login/logout actions, sessions, breaks, and the tenant-side audit trail for attendance changes.

It owns:
- explicit attendance login
- dashboard and Attendance page show only the employee's allowed work modes: office-only and home-only modes are auto-selected; hybrid employees can choose either; attendance action responses preserve these allowed options
- late attendance login requires a trimmed, mandatory free-text reason (up to 500 characters) when the clock-based late-mark policy is enabled and the scheduled working-day start plus grace has passed; holidays are exempt
- the server rejects a late login without a reason before creating a session; cancelling the popup does not start attendance, and submitting it records the server submission-request time
- `attendance_sessions.late_login_reason` stores the reason with the session and the check-in audit event includes it; HR and reporting managers can view it through existing attendance-detail permissions
- explicit attendance logout
- attendance day records
- multiple attendance sessions per day
- multiple breaks per session
- attendance history retrieval
- tenant attendance audit review for tenant_admin users
- ESS employee attendance entry surfaces
- current-session and current-break status needed for ESS banners and dashboard snippets
- credited attendance-minute calculation and full-day/half-day classification
- attendance-report late-mark evaluation and monthly late-mark counting

It does not own:
- app authentication
- leave approval workflow
- holiday configuration

## 2. Locked v1 Rules
- employee app sign-in does not automatically mark attendance
- employees must explicitly perform attendance login and attendance logout actions
- attendance business-day evaluation uses the timezone from the resolved work schedule
- one attendance session per employee per business day is the supported v1 workflow
- tenant-side correction and management flows adjust the existing session's login/logout timing and its breaks; they do not create an additional daily session
- normal employee self-service attendance permits one completed attendance day; re-login after logout is rejected rather than creating another employee session
- multiple breaks per session are supported
- credited attendance minutes include actual worked minutes plus recorded break minutes capped by the resolved work schedule's configured break allowance
- late marks apply only to clock-based attendance days that finish with a full-day classification

## 3. Data Ownership

Primary tables:
- `attendance_days`
- `attendance_sessions`
- `attendance_breaks`
- `attendance_correction_requests`

Shared audit table used by this module:
- `audit_events` in the same Postgres database
- append-only, tenant-scoped, and written through the shared audit writer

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
- `id`, `tenant_id`, `employee_id`, `attendance_day_id`, `attendance_session_id`, and `business_date_key`
- original, requested, and final attendance snapshots
- employee reason, reviewer remarks, `pending`/`approved`/`rejected` status, and submission/review actor and timestamp fields

Minimum `audit_events` fields used by attendance:
- `id`
- `tenant_id`
- `module`
- `action`
- `entity_type`
- `entity_id`
- `summary`
- `actor_user_id`
- `actor_membership_id`
- `actor_role`
- `correlation_id`
- `request_method`
- `request_path`
- `ip_address`
- `user_agent`
- `before_data`
- `after_data`
- `metadata`
- `created_at`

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
- `listTenantAttendanceAuditEvents(session, filters)` for the tenant admin audit page
- `createEmployeeAttendanceCorrectionRequest(input, ctx)`
- `listReviewableAttendanceCorrectionRequests(filters, ctx)`
- `approveAttendanceCorrectionRequest(requestId, ctx)` and `rejectAttendanceCorrectionRequest(requestId, input, ctx)`

Expected audit surfaces:
- `/app/attendance/audit`
- `GET /api/tenant/attendance/audit`
- table-first audit view with a side drawer for full change details

Expected ESS surfaces:
- `/ess/attendance`
- attendance summary cards on `/ess`
- persistent break/status banner on shared ESS shell when the current employee has an active break
- `/ess/team-attendance` manager summary board
- tenant attendance export modal owns its own export-range and employee-selection state, and does not depend on the page search/filter controls
- `/app/attendance/corrections` tenant-admin review queue and `/ess/team-attendance/corrections` direct-manager review queue

## 5. Business Rules
- only the authenticated employee may mark their own attendance in normal employee flows unless an admin correction flow is later added explicitly
- attendance login creates or reuses the attendance day and its single session for the employee's business date in the resolved schedule timezone
- once an employee has completed a session for the current business date, another self-service login is blocked for that day
- if the latest session is still open, duplicate attendance login should be rejected or safely handled without creating overlapping active sessions
- attendance logout closes the active session only
- a scheduled break marked `autoApplyOnLogout` is considered for logout review only when its configured range falls inside the session; a completed positive-duration break fulfils the next eligible scheduled break by sequence, regardless of its actual time
- employees can apply a missing eligible scheduled break at logout or skip it with a recorded reason
- starting a break requires an active session with no active break
- ending a break requires an active break
- the ESS floating break timer window may end a break through the same employee self-service end-break action (`break_end` audit); closing that window while the ESS page is open counts as an employee end-break request, and the break ends only once even if several end triggers fire; this changes no break calculation or credit rule
- break durations and session/day calculations use UTC timestamps, but business date assignment uses the resolved schedule timezone
- attendance must resolve work schedule by target date, not by the employee's current schedule
- if no employee, department, or office assignment exists, attendance falls back to the tenant default schedule
- if no tenant default schedule exists, employee attendance marking must be blocked with a validation error
- full-day and half-day attendance classification thresholds are resolved from the schedule day first, then from the schedule defaults when the day inherits
- attendance classification uses the exact saved threshold values; it must not proportionally scale thresholds based on scheduled minutes
- attendance classification and late-mark evaluation must run in this order:
  1. sum the day's actual worked minutes across attendance sessions
  2. sum the day's recorded break minutes
  3. calculate `creditedAttendanceMinutes = actualWorkedMinutes + min(recordedBreakMinutes, configuredBreakAllowanceMinutes)`
  4. classify as full day when credited attendance minutes are greater than or equal to the resolved full-day minimum
  5. otherwise classify as half day when credited attendance minutes are greater than or equal to the resolved half-day minimum
  6. otherwise classify as short day or absent according to the attendance-state rules
  7. only after a full-day classification, evaluate whether the first login was later than the scheduled start plus grace time
- configured break allowance is a cap, not an automatic credit: no recorded break means zero credited break minutes, and excess break above the cap is not credited
- equality qualifies at attendance thresholds: exactly the full-day minimum is full day, and exactly the half-day minimum is half day
- for clock-based schedules, `lateCutoff = scheduledStartTime + lateMarkGraceMinutes`
- a first login at or before the late cutoff is on time; a first login strictly after the cutoff is late
- a late first login increments the monthly late-mark count only when the final pre-penalty attendance classification is full day
- half-day, short-day, absent, approved-leave, holiday, and weekly-off results must never receive or increment a late mark, even when their first login is after the cutoff
- a full-day result remains eligible for a late mark regardless of how late the employee started; for example, a 12:00 PM first login that still reaches the full-day credited-minutes threshold is full day plus a late mark
- monthly late-mark penalties apply on the configured count itself and each exact multiple; with a configured count of `3`, the 3rd, 6th, 9th, and subsequent matching late marks are penalty events
- a penalty event converts the qualifying full-day report result to the configured full-day LOP or half-day LOP outcome
- schedule changes must be effective-dated so historical attendance continues to resolve against the schedule that was active on that attendance date
- attendance day rows snapshot the resolved schedule name, timezone, source, and holiday state for the business date so history remains understandable even after later assignment changes
- holiday awareness is informational in this slice: holidays are surfaced on the ESS attendance views and day snapshots, but attendance marking is still allowed when work happens on a holiday
- manager ESS views may summarize direct-report attendance, but they do not create or edit attendance on behalf of employees in this slice
- the shared ESS shell may display the current attendance state, including an active break banner, but the attendance module remains the source of truth for that state
- tenant attendance export defaults to all employees and allows optional explicit single- or multi-employee selection inside the export modal
- tenant attendance export must evaluate the selected employees independently from the page-level search, department, or status filters
- an employee may submit one pending correction request per completed attendance date; tenant admins may review any tenant request and reporting managers may review only direct reports
- approval updates the requested session and breaks as an auditable correction; rejection preserves the original record and requires reviewer remarks
- correction submission notifies tenant admins and the employee's direct manager in-app; approval or rejection notifies the requesting employee in-app
- successful tenant-side attendance writes must emit an audit event through the shared audit writer
- audit writes should be performed with the business mutation in the same transaction where practical
- audit payloads must stay tenant-safe: no secrets, no tokens, no raw auth cookies, no raw auth headers, and no unnecessary free-text
- user-facing attendance actions map to audit actions as follows:
  - employee self-service check in -> `check_in`
  - employee self-service check out -> `check_out`
  - employee self-service break start -> `break_start`
  - employee self-service break end -> `break_end`
  - tenant-admin session creation -> `session_create`
  - tenant-admin session correction -> `session_update`
  - tenant-admin attendance cancellation -> `session_cancel`
  - tenant-admin break creation -> `break_create`
  - tenant-admin break correction -> `break_update`
  - correction request submit -> `correction_request_submit`
  - correction request approve -> `correction_request_approve`
- correction request reject -> `correction_request_reject`

Saved attendance report (owned by this module; full rules in `module/ssot/05_SSOT_reports-attendance.md`):
- the module also owns `attendance_report_periods`, `attendance_report_days`, `attendance_report_adjustments`, and `attendance_report_day_history`; they hold derived results and never replace the raw attendance tables
- after a tenant-admin session or break create, correction, or cancellation, and after a correction request is approved, the employee's month in the saved report is recalculated immediately for the affected date
- if that recalculation cannot be done, or the report is locked or past open in payroll, the employee is marked as changed on that month, so the next sync recalculates them and the report shows as out of date
- a directly corrected login, logout, or break is recorded in the saved day's history as "Attendance corrected: ... X to Y"; an attendance change that only renumbers late marks on other days is recorded with a note saying so
- failing to update or mark the saved report never fails the attendance action
- audit actions added for the saved report: `report_sync`, `report_adjustment_create`, `report_adjustment_revoke`, `report_export`

## 6. Failure Cases
- login without valid employee context -> forbidden/unauthorized
- logout without active session -> conflict
- start break without active session -> conflict
- start break when break already active -> conflict
- end break without active break -> conflict
- attendance attempted without a resolvable work schedule -> validation error
- cross-tenant attendance access -> not found

## 7. Audit Requirements
Audit events required for tenant-side attendance flows:
- check in
- check out
- start break
- end break
- session timing correction
- break timing correction
- correction request submit
- correction request approve
- correction request reject

Every attendance audit event must include:
- tenant, actor user, actor membership, and actor role
- module, action, entity type, entity id
- correlation id
- before and after snapshots when the action changes timing or state
- business metadata such as business date, session id, break id, and employee id
- request context such as request method, request path, IP address, and user agent when available

Audit viewer rules:
- the `/app/attendance/audit` page is tenant_admin-only
- the table shows only the most important fields up front
- the side drawer reveals the full summary, business context, request context, before/after data, and metadata
- operational logger output is not the same thing as the audit viewer

## 8. Tests Required
- explicit attendance login creates a session for current tenant business date
- explicit logout closes active session
- completed same-day self-service attendance rejects re-login; corrections adjust the existing session instead
- multiple breaks per session are stored correctly
- duplicate active session creation is prevented
- attendance day calculation respects resolved schedule timezone
- attendance day classification uses weekday threshold overrides exactly when configured
- attendance day classification falls back to schedule default thresholds exactly when weekday overrides are absent
- credited attendance calculation adds recorded break minutes only up to the configured break allowance
- credited attendance calculation grants no break credit when no break is recorded
- exactly meeting the full-day or half-day threshold qualifies for that classification
- a full-day result after the grace cutoff receives and increments a late mark
- a full-day result at the grace cutoff does not receive a late mark
- a full-day result remains late-mark eligible after a substantially late first login when credited minutes still meet the full-day threshold
- half-day and short-day results after the grace cutoff do not receive or increment a late mark
- approved leave, absence, holiday, and weekly-off results do not receive or increment a late mark
- monthly late-mark penalties occur on the configured count and its exact multiples
- historical attendance resolution respects effective-dated schedule assignment changes
- ESS dashboard and `/ess/attendance` show the same day state and business-date timezone
- shared ESS shell banner shows the current active break state consistently across `/ess` and nested ESS pages
- floating break timer: opens only after the break starts successfully, shows the same elapsed time as the banner, shows "Break overdue" from 30 minutes, ends the break once when "End break" is pressed or the window is closed, keeps the break active when the ESS tab is closed or refreshed, and is hidden where the browser lacks support
- manager team attendance summary derives visibility from real direct reports only
- tenant attendance export modal can export all employees by default or a selected employee subset without relying on page filters
- tenant-side attendance actions write an audit event into `audit_events`
- timing changes preserve before/after snapshots in the audit record
- the attendance audit viewer is hidden from non-tenant-admin sessions
- the audit payload never stores secrets, raw cookies, or tokens
- schema coverage exists for `audit_events` indexes used by tenant, entity, and action filtering
- a completed second break outside its configured scheduled window fulfils the second eligible logout break without an additional prompt
- correction submission notifies tenant admins and the direct manager without duplicate delivery when the manager is also a tenant admin
- correction approval and rejection notify the requesting employee

## 9. SSOT Rule
Attendance code must keep authentication separate from attendance intent, preserve normalized session and break storage, and keep the tenant-side audit trail append-only in the shared Postgres database.
