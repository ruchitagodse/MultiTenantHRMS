# SSOT - leave Module
## Status: Implemented and Extended; durable audit integration pending

**Module:** `leave`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_notifications.md`, `04_PRD.md`

## 1. Purpose
This module manages employee leave requests and tenant-admin leave review workflows.

It owns:
- tenant-scoped leave policy settings
- tenant-managed leave types
- leave request submission
- leave request review
- tenant-admin leave creation on behalf of an employee
- leave request status changes
- leave-history retrieval
- ESS employee and manager leave entry surfaces

It does not own:
- holiday source-of-truth records
- employee attendance session operations
- notification channel-routing policy itself

## 2. Locked v1 Rules
- employees can submit leave requests
- tenant admins can approve or decline leave requests
- workflow status values are `pending`, `approved`, `declined`, and `cancelled`
- leave date logic uses tenant default timezone
- holiday interactions use precedence `department -> tenant -> none`
- overlapping leave requests for the same employee are not allowed when an existing request is `pending` or `approved`
- leave balance accounting is policy-year-scoped: each leave year starts from the configured recurring accrual-year boundary, carries forward the previous policy year's remaining balance, then adds only the current policy year's accrual and current-year movements
- the default accrual-year boundary is `January 1`, so existing tenants remain aligned with calendar-year behavior until they choose a different start date
- carry-forward means the previous year's remaining leave balance imported into the new leave year
- opening balance is a separate admin/import entry used for go-live or historical migration, and it is not the same as accrued leave
- current-year accrued leave is credited only from monthly leave accrual history for that leave year
- leave taken is counted only from approved leave requests
- pending reserved leave is counted separately from leave taken
- cancelled approved leave must be rolled back through the balance ledger
- if `accrual_starts_after_probation` is enabled, monthly accrual must not begin until the employee has an `actualConfirmationDate`
- if first-eligible-month accrual slabs are configured, they apply only to the employee's first eligible accrual month and all later months use the standard monthly accrual rate
- tenant-admin leave balance views must not auto-run accrual as a side effect of opening the page
- tenant admin can run a manual accrual refresh for all eligible employees from the leave-settings accrual-run flow
- leave request duration can be fractional in half-day increments when the employee chooses a half-day option during request submission
- a single-day request can be marked as full day or half day
- a multi-day request can be marked as all full days, first-day half-day, or last-day half-day
- the request selector is represented as `halfDayPlacement` with values `none`, `start`, and `end`
- if no half-day option is chosen, the request is treated as all full days
- half-day leave is represented as `0.5` and the accounting ledger must preserve decimal leave amounts
- the tenant employee leave import flow is current-year only and assumes opening balance or carry-forward has already been set separately
- leave-type yearly allocation, minimum days per request, maximum days per request, and minimum advance notice are hard request-time rules
- yearly allocated leave is enforced per leave type within the policy year and is not informational only
- minimum and maximum days per request apply to the total counted leave days, including fractional half-day requests
- minimum advance notice applies to employee/self-service submissions; tenant-admin backdated entries may bypass this check only when explicitly marked as backdated
- tenant-admin leave creation on behalf of an employee can be approved on creation when the tenant flow checkbox is enabled
- tenant-admin leave creation on behalf of an employee may use backdated dates when explicitly marked as a backdated entry
- tenant-admin backdated entries evaluate sandwich and advance-notice rules against the selected applied date, and the stored created_at mirrors that applied date for the tenant-recorded entry
- ESS users must still be blocked from submitting backdated leave
- pending or approved requests may be cancelled by the employee, an authorized manager, or HR/admin according to cancellation authority rules
- employees may cancel their own pending or approved leave only before the leave start date
- an authorized direct manager may cancel pending or approved leave from the leave start date through seven calendar days after the start date, inclusive
- HR/admin may cancel pending backdated leave created on behalf of an employee from the tenant-admin creation/applied date through seven calendar days after that date, inclusive; approved backdated leave uses its final approval/completion date; non-backdated HR/admin cancellation uses the leave start date
- cancelling an approved request releases its balance movement through the leave ledger
- HR/admin cancellation is not blocked by existing attendance sessions; attendance records remain unchanged and downstream accounting may treat the cancelled leave as LOP
- cancellation status transition and accounting release must be atomic and idempotent so concurrent cancellation attempts cannot release the same balance twice

## 3. Data Ownership

Primary tables:
- `leave_policy_settings`
- `leave_types`
- `leave_buckets`
- `leave_requests`

Minimum `leave_policy_settings` fields:
- `tenant_id`
- `paid_leaves_per_month`
- `accrual_enabled`
- `accrual_starts_after_probation`
- `accrual_year_start_month`
- `accrual_year_start_day`
- `carry_forward_enabled`
- `carry_forward_limit`
- `yearly_balance_cap`
- `probation_leave_allowed`
- `paid_leave_during_probation`
- `minimum_service_days_before_leave`
- `allow_loss_of_pay`
- `warn_when_lop_applies`
- `block_request_when_balance_zero`
- `exclude_weekends`
- `exclude_holidays`
- `auto_calculate_days`
- `sandwich_rule_enabled`
- `sandwich_applies_to_weekends`
- `sandwich_applies_to_holidays`
- `sandwich_advance_notice_exemption_days`
- `sandwich_mode`
- `approval_mode`
- `final_approval_authority`

Minimum `leave_types` fields:
- `id`
- `tenant_id`
- `name`
- `code`
- `description`
- `status`
- `is_paid`
- `counts_toward_balance`
- `default_color`
- `yearly_allocated_days`
- `min_days_per_request`
- `max_days_per_request`
- `minimum_advance_notice_days`
- `created_at`
- `updated_at`

Minimum `leave_requests` fields:
- `id`
- `tenant_id`
- `employee_id`
- `leave_type`
- `leave_type_id` nullable link to the configured leave type
- `start_date`
- `end_date`
- `half_day_placement`
- `reason`
- `created_by_membership_id`
- `is_backdated`
- `status`
- `manager_approval_status`
- `hr_approval_status`
- `review_reason`
- `reviewed_by_membership_id`
- `reviewed_at`
- `cancelled_at`
- `cancelled_by_membership_id`
- `cancel_reason`
- `cancel_source`
- `created_at`
- `updated_at`

Supported status values:
- `pending`
- `approved`
- `declined`
- `cancelled`

Minimum leave accounting tables:
- `leave_balance_snapshots`
- `leave_balance_ledger`
- `leave_request_allocations`
- `leave_accrual_runs`
- `leave_policy_accrual_slabs`

Minimum `leave_buckets` fields:
- `id`
- `tenant_id`
- `name`
- `code`
- `status`
- `credit_frequency`
- `credit_timing`
- `credit_count`
- `carry_forward_enabled`
- `carry_forward_limit`
- `yearly_balance_cap`
- `is_default`
- `created_at`
- `updated_at`

Minimum leave accounting fields:
- snapshot must store opening balance, carry-forward, accrued, reserved, consumed, released, corrections, and available paid balance
- ledger must store append-only balance movements with entry types such as `opening_balance`, `carry_forward`, `accrual`, `reserve`, `consume`, `release`, and `correction`
- request allocation must split a leave request into paid leave and loss-of-pay days when needed
- accrual run history must store one record per employee per month to ensure idempotent monthly crediting
- accrual slab settings must store continuous day ranges for the first eligible accrual month together with the amount to credit for that range

## 4. Interface Contracts

Required behaviors:
- `getLeaveSettings(tenantId, ctx)`
- `upsertLeavePolicy(input, ctx)`
- `listLeaveTypes(tenantId, ctx)`
- `createLeaveType(input, ctx)`
- `updateLeaveType(input, ctx)`
- `submitLeaveRequest(input, ctx)`
- `previewEmployeeLeaveRequest(input, ctx)` must accept the same half-day placement selector as submission
- `listEmployeeLeaveRequests(employeeId, ctx)`
- `listTenantLeaveRequests(filters, ctx)`
- `reviewLeaveRequest(requestId, input, ctx)` for tenant-admin approval or decline
- `reviewManagerApprovalRequest(requestId, input, ctx)` for direct-manager approval or decline
- `cancelLeaveRequest(input, ctx)`
- `getLeaveRequestById(requestId, ctx)`
- `setEmployeeOpeningBalance(input, ctx)`
- `getEmployeeLeaveLedgerView(employeeId, ctx)`
- `runTenantAccrualRefresh(tenantId, ctx, asOfDate)` for tenant-admin manual accrual refresh

Settings surfaces implemented:
- `/app/settings/leave`
- `GET /api/tenant/leave-settings`
- `PUT /api/tenant/leave-settings/policy`
- `GET /api/tenant/leave-settings/types`
- `POST /api/tenant/leave-settings/types`
- `PATCH /api/tenant/leave-settings/types/[typeId]`
- leave types settings use a tabular list with side-drawer create/edit; successful save closes the drawer and unsuccessful save keeps the drawer open with the error shown inline
- leave policy settings use view mode by default, explicit edit mode, and a review-changes confirmation before save
- unchanged leave-type edits must not send an update request

Expected ESS surfaces:
- `/ess/leave`
- manager approval entry point in ESS when reporting-manager capability is present

Tenant leave creation surfaces implemented:
- `/app/leave`
- `GET /api/tenant/leave-requests`
- `POST /api/tenant/leave-requests`
- `POST /api/tenant/leave-requests/preview`
- tenant leave creation uses a searchable employee picker instead of a plain dropdown
- tenant leave creation exposes a backdated-entry toggle, an applied-date control for backdated entries, and an approve-on-creation toggle

Implemented tenant-admin leave ledger surfaces:
- `/app/employees/[employeeId]` leave tab
- `GET /api/tenant/employees/[employeeId]?tab=leave`
- `GET /api/tenant/employees/[employeeId]/leave-balance`
- `PATCH /api/tenant/employees/[employeeId]/leave-balance`
- `POST /api/tenant/leave-balance`

## 5. Business Rules
- leave policy defaults must resolve even when no tenant-specific policy row exists yet
- leave types are tenant-scoped and admin-managed; archived leave types stay in history but should not be offered for new requests
- leave request calculation must consume leave policy settings rather than hardcoded tenant rules
- employees may submit leave only for themselves in standard flows
- tenant admins may submit leave on behalf of an employee from `/app/leave`
- tenant admins may manually refresh accrual for all eligible employees in a tenant from the leave-settings accrual-run flow
- tenant admin may review leave only within their tenant
- leave dates are business dates in tenant default timezone
- start date must be on or before end date
- submit must reject when requested date range overlaps an existing leave request for the same employee with status `pending` or `approved`
- overlap is defined as `existing.start_date <= new.end_date` and `existing.end_date >= new.start_date`
- declined requests do not block a new submission for the same date range
- approved/declined requests remain stored and queryable; they do not disappear from history
- leave classification in reporting must account for holiday precedence supplied by holidays module
- successful review actions must trigger notification workflow through notifications module contract
- successful cancellation must release the associated balance movement and trigger the cancellation notification workflow
- leave notification delivery channels are resolved through `notification-preferences` category `leave_management`
- leave channel configuration can enable or disable optional email-capable delivery while respecting mandatory in-app rules declared in notifications contracts
- opening balance may be entered manually by tenant admin on the employee leave ledger view for go-live or migration scenarios
- a zero opening balance is a valid initialized balance and must still create an auditable opening-balance ledger entry
- when opening balance is set or adjusted, the system must write an auditable ledger entry rather than overwriting derived balance values directly
- leave year totals must be derived from the ledger and snapshot, not from request rows alone
- current-year balance calculation must treat carry-forward as the previous policy year's remaining balance and then apply only the current policy year's accrual, taken, pending reserved, released, and corrections
- monthly accrual is idempotent per employee and month
- monthly accrual must not start until `actualConfirmationDate` exists when probation gating is enabled
- if `actualConfirmationDate` is blank, the system must not fall back to `plannedConfirmationDate` or `joinDate` for automatic accrual
- the recurring accrual-year boundary is configured by month/day on leave policy settings and defaults to `January 1`
- first-eligible-month accrual slabs, when present, must validate as continuous from day `1` through month end without gaps
- first-eligible-month accrual slabs affect only the first eligible accrual month; they must not replace the standard monthly accrual amount for later months
- the tenant-admin manual accrual refresh processes eligible employees for the tenant and records the processed employee count
- tenant-admin employee leave ledger reads must use stored balance state and must not auto-recalculate accrual on page load
- request submission and preview must accept a half-day placement selector and translate it into numeric accounting without forcing users to type decimal values manually
- leave request preview must return the computed accounting split so ESS can warn when the request will spill into Loss of Pay
- when preview indicates any LOP days, the ESS submit flow must surface a confirmation step before the request is committed
- the confirmation dialog is a UI presentation of preview data and is not stored as separate database state
- final submission must re-evaluate the request on the server and must not rely only on the client-side confirmation state
- tenant-admin leave creation may commit immediately as approved when the approve-on-creation toggle is enabled
- tenant-admin backdated submissions must still respect leave-type min/max, yearly allocation, overlap, and balance rules
- leave import rows must be rejected when they belong to a past year
- leave import preview must warn that opening balance/carry-forward should already be present before import
- tenant leave import must require an explicit tenant-selected Loss of Pay leave code mapping before preview or commit
- the import LOP mapping is a tenant-provided accounting code selection, not a hardcoded system default
- when a leave request becomes approved (submitted and approved at once, approved by a manager, or approved by a reviewer) or is cancelled, the employee's days in the saved attendance report are recalculated immediately for every month the leave covers
- the first month is recalculated from the leave's own start date; later months from the 1st
- if the employee's days cannot be recalculated, or the report is locked or past open in payroll, the employee is marked as changed on that month instead, so the next sync recalculates them and the page shows the report as out of date
- the day history records such a change as "Changed because leave was approved or cancelled"
- failing to update the saved report never fails the leave action

## 6. Failure Cases
- cross-tenant leave access -> not found
- invalid date range -> validation error
- overlapping request for same employee where existing status is `pending` or `approved` -> conflict
- unauthorized approval attempt -> forbidden
- approving already reviewed request -> conflict
- declining already reviewed request -> conflict
- cancelling a request that is not pending or approved -> conflict
- employee cancellation on or after the leave start date -> conflict
- manager cancellation before the leave start date or more than seven calendar days after it -> conflict
- HR/admin cancellation of non-backdated leave before the leave start date or more than seven calendar days after it -> conflict
- HR/admin cancellation of pending backdated tenant-admin leave before the creation/applied date, or approved backdated tenant-admin leave before final approval/completion, or more than seven calendar days after the applicable anchor -> conflict
- cancelling started leave by an unauthorized actor -> conflict/forbidden

## 7. Audit Requirements
Audit events required for:
- leave request reviewed
- leave request status changed
- leave request cancelled

The current implementation emits leave audit events through application logging. These events must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. Tests Required
- employee can submit valid leave request
- invalid date range is rejected
- employee cannot submit a leave request that overlaps existing `pending` leave for same employee
- employee cannot submit a leave request that overlaps existing `approved` leave for same employee
- employee can submit a leave request for dates previously declined
- tenant admin can approve pending request
- tenant admin can decline pending request
- already reviewed request cannot be reviewed again
- leave date and holiday interaction uses tenant timezone and holiday precedence correctly
- review action triggers notification call
- opening balance import creates an auditable ledger entry
- carry-forward is treated as previous year remaining balance
- current-year accrual is created only from monthly accrual history
- actual confirmation date is required before accrual begins when probation gating is enabled
- missing actual confirmation date prevents automatic accrual
- first-eligible-month accrual slab configuration validates continuous ranges and month-end coverage
- manual tenant accrual refresh updates stored ledger/snapshot state for each processed eligible employee
- cancelled approved leave rolls back the taken amount
- half-day leave can be submitted as a numeric half-day selection and is stored as a fractional leave amount
- multi-day fractional leave uses first-day half-day or last-day half-day placement
- current-year leave import rejects past-year rows
- cancelled leave releases the associated balance movement and remains visible in request history
- employee cancellation is allowed before the leave start date and blocked on the start date
- authorized manager cancellation is allowed from the leave start date through start date plus seven calendar days, inclusive
- HR/admin cancellation of pending backdated tenant-admin leave is allowed from its creation/applied date through seven calendar days after that date, inclusive; approved backdated leave uses final approval/completion as the anchor
- concurrent cancellation attempts create at most one cancellation transition and one set of release-ledger movements

## 9. SSOT Rule
Leave code must preserve the review workflow and tenant/employee scoping exactly as defined here.
