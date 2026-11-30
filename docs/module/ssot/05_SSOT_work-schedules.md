# SSOT - work-schedules Module
## Status: Implemented and Extended; break-allowance calculation remains a code gap

**Module:** `work-schedules`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `04_PRD.md`

## 1. Purpose
This module manages reusable tenant-scoped work schedule templates and effective-dated work-schedule assignments used by attendance and leave logic.

It owns:
- work schedule template create/update/list/archive/restore operations
- default schedule designation
- schedule timezone
- schedule-level attendance thresholds for full day and half day classification
- duration-based and clock-based schedule definitions
- per-day working time configuration
- optional weekday attendance-threshold overrides that inherit from the schedule by default
- schedule-level break allowance used when calculating credited attendance minutes
- optional clock-based late-mark policy, grace minutes, monthly penalty cycle, and penalty mode
- monthly occurrence rules for alternate working Saturdays and similar recurring weekday patterns
- effective-dated schedule assignment and resolution
- attendance-timezone resolution through the resolved work schedule

It does not own:
- attendance punches
- holiday calendars
- leave requests

## 2. Live Scope
Work schedules in this slice support:
- schedule name
- effective from date
- schedule timezone
- standard hours per day
- schedule-level full-day and half-day attendance minimums
- schedule type (`duration_based`, `clock_based`)
- day-level enabled/disabled working time configuration
- optional weekday-level full-day and half-day attendance minimum overrides
- configured break allowance in minutes (SSOT requirement; persistence and attendance-credit calculation are not yet implemented)
- optional late-mark policy for clock-based schedules
- monthly occurrence overrides for weekday rules, starting with Saturday patterns such as:
  - 1st/3rd/5th Saturday working
  - 2nd/4th Saturday working
  - all Saturdays working
  - all Saturdays off
- active/archived state
- default flag
- effective-dated schedule assignments at:
  - employee
  - department
  - office
  - tenant

Later planned scope:
- multi-segment work windows beyond the locked configured break-allowance rule
- overtime rule linkage
- attendance regularization dependencies

## 3. Data Ownership

Primary tables:
- `work_schedules`
- `work_schedule_days`
- `work_schedule_day_breaks`
- `work_schedule_day_occurrences`
- `work_schedule_assignments`

Minimum `work_schedules` fields:
- `id`
- `tenant_id`
- `name`
- `effective_from`
- `timezone`
- `standard_hours_per_day`
- `full_day_minimum_minutes`
- `half_day_minimum_minutes`
- `schedule_type`
- `break_allowance_minutes` (required by SSOT; currently absent from the implementation schema)
- `late_mark_enabled`
- `late_mark_grace_minutes`
- `allowed_late_marks_per_month`
- `late_mark_penalty_mode`
- `is_default`
- `status`
- `created_at`
- `updated_at`

Minimum `work_schedule_day_breaks` fields:
- `id`
- `work_schedule_day_id`
- `name`
- `start_time`
- `end_time`
- `duration_minutes`
- `sort_order`
- `auto_apply_on_logout`
- `created_at`
- `updated_at`

Minimum `work_schedule_days` fields:
- `id`
- `work_schedule_id`
- `day_of_week`
- `enabled`
- `daily_minutes`
- `start_time`
- `end_time`
- `full_day_minimum_minutes`
- `half_day_minimum_minutes`
- `created_at`
- `updated_at`

Minimum `work_schedule_assignments` fields:
- `id`
- `tenant_id`
- `work_schedule_id`
- `assignee_type`
- `assignee_id`
- `effective_from`
- `effective_to`
- `assigned_by_user_id`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Implemented behaviors:
- `listWorkSchedules(tenantId, ctx)`
- `createWorkSchedule(input, ctx)`
- `updateWorkSchedule(input, ctx)`
- `archiveWorkSchedule(scheduleId, tenantId, ctx)`
- `restoreWorkSchedule(scheduleId, tenantId, ctx)`
- `setDefaultWorkSchedule(scheduleId, tenantId, ctx)`
- `getWorkScheduleById(scheduleId, tenantId, ctx)`
- `createWorkScheduleAssignment(input, ctx)`
- `updateWorkScheduleAssignment(input, ctx)`
- `endWorkScheduleAssignment(assignmentId, effectiveTo, ctx)`
- `resolveWorkScheduleForEmployee(employeeId, targetDate, ctx)`
- `resolveAttendanceTimezone(employeeId, targetDate, ctx)`

Live tenant admin UI surfaces:
- `/app/settings/work-schedules`
- add/edit schedule drawer in the settings workspace
  - schedule-level attendance thresholds
  - per-weekday `Use custom thresholds for this day` toggle with inherited-default behavior
- direct assignment controls inside:
  - `/app/settings/departments`
  - `/app/settings/offices`

Live HTTP surfaces:
- `GET /api/tenant/work-schedules`
- `POST /api/tenant/work-schedules`
- `GET /api/tenant/work-schedules/[scheduleId]`
- `PATCH /api/tenant/work-schedules/[scheduleId]`
- `DELETE /api/tenant/work-schedules/[scheduleId]`
- `GET /api/tenant/work-schedules/resolve`
- `POST /api/tenant/work-schedule-assignments`
- `GET /api/tenant/work-schedule-assignments`
- `PATCH /api/tenant/work-schedule-assignments/[assignmentId]`

`PATCH /api/tenant/work-schedules/[scheduleId]` also supports:
- `{ action: "set_default" }`
- `{ action: "restore" }`

## 5. Business Rules
- only one default work schedule may exist per tenant at a time
- archived schedules cannot be assigned in new downstream flows
- archived schedules may be restored back to `active` by tenant admins
- restoring a schedule does not automatically mark it as default
- schedule day rows must be consistent with the selected schedule type
- named day breaks support start/end times, duration, ordering, and `autoApplyOnLogout`
- `autoApplyOnLogout` makes a break eligible for logout review when its configured time range falls within the employee session; a completed actual break does not have to overlap that scheduled time window
- attendance fulfils eligible logout breaks by the sequence of completed positive-duration breaks, while retaining the actual timestamps as the attendance record
- named breaks must not overlap and must remain within the configured working window
- schedule-level full-day and half-day minimums are the default attendance classification thresholds for all working days
- `break_allowance_minutes` is a non-negative schedule-level cap on recorded break time that may be credited toward attendance classification
- credited attendance minutes are `actual worked minutes + min(recorded break minutes, break_allowance_minutes)`
- configured break allowance is not granted automatically when no break was recorded; only recorded break minutes up to the configured cap are credited
- recorded break minutes above the configured allowance do not increase credited attendance minutes
- weekday-level attendance thresholds are optional overrides; when absent, the weekday inherits the schedule-level thresholds
- if a weekday override is present, both full-day and half-day minimums must be provided together
- weekday half-day minimum must be less than weekday full-day minimum
- weekday full-day minimum must not exceed that weekday's scheduled working minutes
- off days must not carry active weekday attendance-threshold overrides
- late-mark policy is supported only for clock-based schedules because it requires a scheduled start time
- late-mark grace minutes are measured from the resolved schedule day's start time
- a login exactly at the scheduled start plus grace boundary is on time; a first login strictly after that boundary is late
- late-mark policy is evaluated only after credited attendance minutes classify the day as full day
- half-day, short-day, absent, approved-leave, holiday, and weekly-off results must not receive or increment a late mark
- when enabled, the monthly late-mark penalty applies on the configured count itself and on each exact multiple of that count; for a count of `3`, penalties occur on late marks `3`, `6`, `9`, and so on
- late-mark penalty mode may convert the qualifying full-day result to full-day LOP or half-day LOP for reporting and payroll
- schedule timezone is the attendance-timezone source once schedule assignment is live
- the employee, department, office, and tenant profile timezone fields do not independently override the resolved work schedule timezone
- the resolved schedule timezone is copied to the attendance day when the day is created and remains authoritative for that historical day
- attendance day boundaries, including a stale-session automatic checkout, are calculated in the stored attendance-day timezone
- if an employee forgets to check out, the session is closed at 23:59:59.999 on that attendance day in the stored attendance-day timezone; the UTC value persisted in the database is only the equivalent instant
- monthly occurrence rules may override the base weekday rule for the matching occurrence only
- if no monthly occurrence rule matches a weekday, the normal weekday rule applies
- schedule assignment uses layered fallback in this order:
  - employee assignment
  - department assignment
  - office assignment
  - tenant default schedule
- the first matching assignment in that order wins
- assignment resolution is always by target date, never by current employee state
- attendance must not invent a schedule outside this fallback order once assignment is implemented
- changing a shift creates a new effective-dated assignment record instead of overwriting history
- overlapping assignments for the same assignee and date range must be rejected
- the tenant default schedule is the final fallback and must be active before employee attendance marking is enabled; it may be selected through the tenant assignment or the active schedule marked `isDefault = true`
- a missing assignment at one level falls through to the next level; a selected schedule with an invalid or missing timezone is a validation error, not a reason to inherit another level's timezone
- employee-level shift changes may be managed by tenant admins and direct reporting managers only
- department, office, and tenant assignments remain tenant-admin controlled in the first pass
- work-schedule resolution must not expose arbitrary coworker schedules to normal employee sessions
- employee sessions may resolve:
  - their own schedule
  - a direct report schedule when manager capability applies
- tenant admins may resolve any employee schedule inside their tenant
- creating, updating, archiving, restoring, or setting as default a work schedule, and creating, updating, or ending a schedule assignment, marks every saved attendance report month of the tenant as changed for all employees (`changed_all_employees`); the next report sync then recalculates every employee
- the marking is not narrowed to the office, department, or employee the change applies to; the report cannot yet tell who is affected, so it recalculates everyone (safe, but slower for large tenants)
- failing to mark the saved report never fails the schedule or assignment change

## 6. Failure Cases
- duplicate schedule name in tenant -> conflict
- invalid schedule timezone -> validation error
- invalid day or time payload -> validation error
- negative break allowance -> validation error
- enabled late-mark policy on a duration-based schedule -> validation error
- enabled late-mark policy without a usable scheduled start time -> validation error
- incomplete weekday attendance-threshold override -> validation error
- weekday half-day threshold greater than or equal to weekday full-day threshold -> validation error
- weekday full-day threshold greater than scheduled day minutes -> validation error
- overlapping assignment for the same assignee -> conflict
- missing tenant default schedule for attendance resolution -> validation error
- break allowance persistence or credited-minute calculation unavailable -> implementation gap; attendance must not claim the locked break-credit behavior until this is implemented
- cross-tenant schedule lookup -> not found
- unauthorized management attempt -> forbidden
- employee attempt to resolve a non-self, non-direct-report schedule -> forbidden

## 7. Audit Requirements
Audit events required for:
- work schedule created
- work schedule updated
- work schedule archived
- work schedule restored
- default work schedule changed
- work schedule assignment created
- work schedule assignment updated
- work schedule assignment ended

The current implementation emits these events through application logging. They must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. Dependency Notes
- attendance depends on this module for work schedule assignment, timezone resolution, target-date schedule interpretation, and exact threshold resolution for day classification
- attendance depends on this module for the configured break allowance and clock-based late-mark policy resolved for the target date
- the current implementation supports named per-day breaks and logout auto-application, but does not yet implement the schedule-level break allowance or credited attendance-minute calculation
- attendance-day timezone snapshots must be used for historical attendance calculations even if the employee's schedule, department, office, or tenant configuration changes later
- leave should later rely on these templates for business-day logic where schedule-aware leave rules are needed
- employee, department, and office modules are the assignment sources for layered fallback
- reporting-manager authority depends on a real employee-manager relationship rather than free-text manager names
- tenant default schedule remains the final fallback and should always exist before employee-side attendance marking starts

## 9. SSOT Rule
Work-schedule management code must match this contract. If attendance or leave consumes these templates, update this SSOT and dependent SSOTs together.
