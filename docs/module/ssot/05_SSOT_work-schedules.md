# SSOT - work-schedules Module
## Status: Implemented and Extended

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
- break handling for clock-based schedules (decision pending: fixed break minutes vs multi-segment work windows)
- overtime rule linkage
- attendance regularization dependencies

## 3. Data Ownership

Primary tables:
- `work_schedules`
- `work_schedule_days`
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
- `is_default`
- `status`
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
- `archiveWorkSchedule(scheduleId, ctx)`
- `restoreWorkSchedule(scheduleId, ctx)`
- `setDefaultWorkSchedule(scheduleId, ctx)`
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
- inactive schedules cannot be assigned in new downstream flows
- archived schedules may be restored back to `active` by tenant admins
- restoring a schedule does not automatically mark it as default
- schedule day rows must be consistent with the selected schedule type
- schedule-level full-day and half-day minimums are the default attendance classification thresholds for all working days
- weekday-level attendance thresholds are optional overrides; when absent, the weekday inherits the schedule-level thresholds
- if a weekday override is present, both full-day and half-day minimums must be provided together
- weekday half-day minimum must be less than weekday full-day minimum
- weekday full-day minimum must not exceed that weekday's scheduled working minutes
- off days must not carry active weekday attendance-threshold overrides
- schedule timezone is the attendance-timezone source once schedule assignment is live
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
- tenant default schedule assignment must exist before employee attendance marking is enabled
- employee-level shift changes may be managed by tenant admins and direct reporting managers only
- department, office, and tenant assignments remain tenant-admin controlled in the first pass
- work-schedule resolution must not expose arbitrary coworker schedules to normal employee sessions
- employee sessions may resolve:
  - their own schedule
  - a direct report schedule when manager capability applies
- tenant admins may resolve any employee schedule inside their tenant

## 6. Failure Cases
- duplicate schedule name in tenant -> conflict
- invalid schedule timezone -> validation error
- invalid day or time payload -> validation error
- incomplete weekday attendance-threshold override -> validation error
- weekday half-day threshold greater than or equal to weekday full-day threshold -> validation error
- weekday full-day threshold greater than scheduled day minutes -> validation error
- overlapping assignment for the same assignee -> conflict
- missing tenant default schedule for attendance resolution -> validation error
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

## 8. Dependency Notes
- attendance depends on this module for work schedule assignment, timezone resolution, target-date schedule interpretation, and exact threshold resolution for day classification
- leave should later rely on these templates for business-day logic where schedule-aware leave rules are needed
- employee, department, and office modules are the assignment sources for layered fallback
- reporting-manager authority depends on a real employee-manager relationship rather than free-text manager names
- tenant default schedule remains the final fallback and should always exist before employee-side attendance marking starts

## 9. SSOT Rule
Work-schedule management code must match this contract. If attendance or leave consumes these templates, update this SSOT and dependent SSOTs together.
