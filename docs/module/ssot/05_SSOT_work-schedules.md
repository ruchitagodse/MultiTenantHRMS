# SSOT - work-schedules Module
## Status: Planned

**Module:** `work-schedules`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages reusable tenant-scoped work schedule templates used by attendance and leave logic.

It owns:
- work schedule template create/update/list/archive operations
- default schedule designation
- duration-based and clock-based schedule definitions
- per-day working time configuration

It does not own:
- attendance punches
- holiday calendars
- leave requests

## 2. Planned Scope
Work schedules in the first pass will support:
- schedule name
- effective from date
- standard hours per day
- schedule type (`duration_based`, `clock_based`)
- day-level enabled/disabled working time configuration
- active/inactive state
- default flag

Later planned scope:
- office/location assignment
- department assignment
- overtime rule linkage
- attendance regularization dependencies

## 3. Data Ownership

Primary tables:
- `work_schedules`
- `work_schedule_days`

Minimum fields:
- `id`
- `tenant_id`
- `name`
- `effective_from`
- `standard_hours_per_day`
- `schedule_type`
- `is_default`
- `status`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `listWorkSchedules(tenantId, ctx)`
- `createWorkSchedule(input, ctx)`
- `updateWorkSchedule(input, ctx)`
- `archiveWorkSchedule(scheduleId, ctx)`
- `setDefaultWorkSchedule(scheduleId, ctx)`
- `getWorkScheduleById(scheduleId, tenantId, ctx)`

Planned tenant admin UI surfaces:
- `/app/settings/work-schedules`
- add/edit schedule drawer in the settings workspace

## 5. Business Rules
- only one default work schedule may exist per tenant at a time
- inactive schedules cannot be assigned in new downstream flows
- schedule day rows must be consistent with the selected schedule type

## 6. Failure Cases
- duplicate schedule name in tenant -> conflict
- invalid day or time payload -> validation error
- cross-tenant schedule lookup -> not found
- unauthorized management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- work schedule created
- work schedule updated
- work schedule archived
- default work schedule changed

## 8. Dependency Notes
- attendance should later depend on this module for work schedule assignment and interpretation
- leave should later rely on these templates for business-day logic where schedule-aware leave rules are needed

## 9. SSOT Rule
Work-schedule management code must match this contract. If attendance or leave consumes these templates, update this SSOT and dependent SSOTs together.
