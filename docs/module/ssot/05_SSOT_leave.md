# SSOT - leave Module
## Status: Draft

**Module:** `leave`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_notifications.md`, `04_PRD.md`

## 1. Purpose
This module manages employee leave requests and tenant-admin leave review workflows.

It owns:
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

## 3. Data Ownership

Primary tables:
- `leave_requests`
- optional `leave_types` if modeled separately later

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
- `submitLeaveRequest(input, ctx)`
- `listEmployeeLeaveRequests(employeeId, ctx)`
- `listTenantLeaveRequests(filters, ctx)`
- `approveLeaveRequest(requestId, input, ctx)`
- `declineLeaveRequest(requestId, input, ctx)`
- `getLeaveRequestById(requestId, ctx)`

Expected ESS surfaces:
- `/ess/leave`
- manager approval entry point in ESS when reporting-manager capability is present

## 5. Business Rules
- employees may submit leave only for themselves in standard flows
- tenant admin may review leave only within their tenant
- leave dates are business dates in tenant default timezone
- start date must be on or before end date
- approved/declined requests remain stored and queryable; they do not disappear from history
- leave classification in reporting must account for holiday precedence supplied by holidays module
- successful review actions must trigger notification workflow through notifications module contract

## 6. Failure Cases
- cross-tenant leave access -> not found
- invalid date range -> validation error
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
- tenant admin can approve pending request
- tenant admin can decline pending request
- already reviewed request cannot be reviewed again
- leave date and holiday interaction uses tenant timezone and holiday precedence correctly
- review action triggers notification call

## 9. SSOT Rule
Leave code must preserve the review workflow and tenant/employee scoping exactly as defined here.
