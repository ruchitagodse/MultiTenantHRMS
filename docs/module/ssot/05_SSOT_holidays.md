# SSOT - holidays Module
## Status: Implemented

**Module:** `holidays`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_departments.md`, `04_PRD.md`

## 1. Purpose
This module manages holiday records used by tenant setup, leave interactions, attendance interpretation, and reporting.

It owns:
- tenant-wide holiday records
- department-specific holiday records
- holiday lookup for business-date classification
- holiday settings UI inside the tenant Settings workspace

It does not own:
- leave approval workflow
- attendance session creation
- employee department assignment

## 2. Locked v1 Rules
- v1 supports both tenant-wide and department-specific holidays.
- v1 supports only `compulsory` holidays; optional holidays are not part of the active product contract.
- tenant-wide holiday setup is the default/base setup.
- holiday business-date evaluation uses tenant default timezone.
- holiday precedence is `department -> tenant -> none`.

## 3. Data Ownership

Primary tables:
- `holidays`

Minimum fields:
- `id`
- `tenant_id`
- `name`
- `holiday_date`
- `holiday_type`
- `scope`
- `department_id` nullable for tenant-wide holidays
- `created_at`
- `updated_at`

Supported scope values:
- `tenant`
- `department`

Supported holiday type values:
- `compulsory`

## 4. Interface Contracts

Required behaviors:
- `listHolidays(tenantId, filters, ctx)`
- `createHoliday(input, ctx)`
- `updateHoliday(input, ctx)`
- `deleteHoliday(holidayId, ctx)`
- `resolveHolidayForEmployee(employeeId, targetDate, ctx)`
- `resolveHolidayForDepartment(departmentId, targetDate, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/holidays`
- `POST /api/tenant/holidays`
- `GET /api/tenant/holidays/[holidayId]`
- `PATCH /api/tenant/holidays/[holidayId]`
- `DELETE /api/tenant/holidays/[holidayId]`

Tenant admin UI surfaces implemented:
- `/app/settings/holidays`
- `/app/holidays` redirects to `/app/settings/holidays`

## 5. Business Rules
- only tenant admin may manage holiday records in v1
- tenant-wide holidays apply to all employees in tenant unless a department-specific rule applies for the employee
- all holiday records represent enforced closures and use the `compulsory` type
- department-specific holiday requires a valid active department
- holiday evaluation must use the tenant default timezone when converting timestamps to business dates
- if multiple records conflict on same date and scope, validation should prevent ambiguous duplicates where practical
- creating, updating, or deleting a holiday marks the saved attendance report as changed for the holiday's month, for all employees (`changed_all_employees`); when a holiday's date is updated, both the old and the new month are marked
- the saved report is not recalculated automatically: the report page shows its last-synced date in red and a tenant admin runs the sync, which then recalculates every employee
- failing to mark the saved report never fails the holiday change

## 6. Failure Cases
- cross-tenant holiday access -> not found
- department-scoped holiday with invalid department -> validation/conflict
- duplicate ambiguous holiday entries -> conflict
- unauthorized holiday management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- holiday created
- holiday updated
- holiday deleted

## 8. Tests Required
- tenant-wide holiday applies when no department-specific holiday exists
- department-specific holiday overrides tenant-wide holiday for matching employee
- unrelated departments do not inherit another department’s holiday
- holiday evaluation respects tenant default timezone
- invalid department-scoped holiday is rejected

## 9. SSOT Rule
Holiday logic must implement precedence exactly as documented here. If precedence changes, update leave and reporting SSOTs in the same change.

## 10. Implementation Notes
- the first live UI keeps Holidays inside the tenant Settings workspace rather than the operations navigation
- holiday management uses a settings-style page layout with KPI cards, right-aligned actions, and a drawer-based create/edit flow
- duplicate holiday entries for the same tenant date and scope are rejected in the service layer
- duplicate department-scoped entries for the same department and date are rejected in the service layer
- existing tenant holiday records may be backfilled to explicitly store the holiday type during schema rollout, but the backfill must preserve the original records and avoid destructive cleanup
