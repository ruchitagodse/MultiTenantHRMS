# SSOT - leave Module
## Status: Implemented (Core Flows)

**Module:** `leave`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_notifications.md`, `04_PRD.md`

## 1. Purpose
This module manages employee leave requests and tenant-admin leave review workflows.

It owns:
- tenant-scoped leave policy settings
- tenant-managed leave types
- leave request submission
- leave request review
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
- workflow status values are `pending`, `approved`, `declined`
- leave date logic uses tenant default timezone
- holiday interactions use precedence `department -> tenant -> none`
- overlapping leave requests for the same employee are not allowed when an existing request is `pending` or `approved`

## 3. Data Ownership

Primary tables:
- `leave_policy_settings`
- `leave_types`
- `leave_requests`

Minimum `leave_policy_settings` fields:
- `tenant_id`
- `paid_leaves_per_month`
- `accrual_enabled`
- `accrual_starts_after_probation`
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
- `created_at`
- `updated_at`

Minimum `leave_requests` fields:
- `id`
- `tenant_id`
- `employee_id`
- `leave_type`
- `start_date`
- `end_date`
- `reason`
- `status`
- `review_reason`
- `reviewed_by_membership_id`
- `reviewed_at`
- `created_at`
- `updated_at`

Supported status values:
- `pending`
- `approved`
- `declined`

## 4. Interface Contracts

Required behaviors:
- `getLeaveSettings(tenantId, ctx)`
- `upsertLeavePolicy(input, ctx)`
- `listLeaveTypes(tenantId, ctx)`
- `createLeaveType(input, ctx)`
- `updateLeaveType(input, ctx)`
- `submitLeaveRequest(input, ctx)`
- `listEmployeeLeaveRequests(employeeId, ctx)`
- `listTenantLeaveRequests(filters, ctx)`
- `approveLeaveRequest(requestId, input, ctx)`
- `declineLeaveRequest(requestId, input, ctx)`
- `getLeaveRequestById(requestId, ctx)`

Settings surfaces implemented:
- `/app/settings/leave`
- `GET /api/tenant/leave-settings`
- `PUT /api/tenant/leave-settings/policy`
- `GET /api/tenant/leave-settings/types`
- `POST /api/tenant/leave-settings/types`
- `PATCH /api/tenant/leave-settings/types/[typeId]`

Expected ESS surfaces:
- `/ess/leave`
- manager approval entry point in ESS when reporting-manager capability is present

## 5. Business Rules
- leave policy defaults must resolve even when no tenant-specific policy row exists yet
- leave types are tenant-scoped and admin-managed; archived leave types stay in history but should not be offered for new requests
- leave request calculation must eventually consume leave policy settings rather than hardcoded tenant rules
- employees may submit leave only for themselves in standard flows
- tenant admin may review leave only within their tenant
- leave dates are business dates in tenant default timezone
- start date must be on or before end date
- submit must reject when requested date range overlaps an existing leave request for the same employee with status `pending` or `approved`
- overlap is defined as `existing.start_date <= new.end_date` and `existing.end_date >= new.start_date`
- declined requests do not block a new submission for the same date range
- approved/declined requests remain stored and queryable; they do not disappear from history
- leave classification in reporting must account for holiday precedence supplied by holidays module
- successful review actions must trigger notification workflow through notifications module contract
- leave notification delivery channels are resolved through `notification-preferences` category `leave_management`
- leave channel configuration can enable or disable optional email-capable delivery while respecting mandatory in-app rules declared in notifications contracts

## 6. Failure Cases
- cross-tenant leave access -> not found
- invalid date range -> validation error
- overlapping request for same employee where existing status is `pending` or `approved` -> conflict
- unauthorized approval attempt -> forbidden
- approving already reviewed request -> conflict
- declining already reviewed request -> conflict

## 7. Audit Requirements
Audit events required for:
- leave request reviewed
- leave request status changed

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

## 9. SSOT Rule
Leave code must preserve the review workflow and tenant/employee scoping exactly as defined here.
