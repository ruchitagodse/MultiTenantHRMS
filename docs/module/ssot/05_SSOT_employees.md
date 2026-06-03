# SSOT - employees Module
## Status: Implemented and Restructured

**Module:** `employees`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_memberships-users.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped employee HR records as a small subsystem inside the tenant workspace.

It owns:
- employee list management
- add employee quick-create flow
- employee detail view and edit flows
- linking employee records to memberships where applicable
- tenant-admin employee invite/create workflows in v1
- direct-report relationship data used to derive reporting-manager ESS capability

It does not own:
- authentication token verification
- platform-admin tenant provisioning
- attendance, leave, or holiday calculations

## 2. v1 Scope
Employee module supports:
- employee list page at `/app/employees`
- add employee drawer for quick create
- employee detail page at `/app/employees/[employeeId]`
- create employee HR record
- create employee with optional tenant login access provisioning
- assign department
- maintain employment profile state needed by downstream modules
- separate employee status and account state presentation
- consume department, office, and job-title settings as tenant configuration sources
- provide the employee-side source record used by `/ess` capability checks and dashboard summaries
- employee document categories configured from Settings
- employee-profile document upload/list flows for employee-specific files
- employee-profile document edit, replace, archive, and history-log flows as an additive extension to the existing upload/list experience

Future-ready but deferred:
- bulk CSV import final design
- resignation workflows
- payroll implementation
- employee document expiry/acknowledgement automation

## 3. Data Ownership

Primary tables:
- `employees`

Minimum fields:
- `id`
- `tenant_id`
- `membership_id`
- `first_name`
- `last_name`
- `employee_code` if adopted
- `display_name`
- `email`
- `department_id`
- `designation`
- `employee_status`
- `employment_status`
- `join_date`
- `office`
- `line_manager_name`
- `manager_employee_id`
- `phone`
- `timezone`
- `address`
- `created_at`
- `updated_at`

Visible employee status values in v1:
- `active`
- `onboarding`
- `probation`
- `on_leave`

Underlying employment status minimums:
- `active`
- `inactive`
- `resigned`
- `terminated`

## 4. Interface Contracts

Required behaviors:
- `listEmployees(tenantId, filters, ctx)`
- `getEmployeeById(employeeId, tenantId, ctx)`
- `createEmployee(input, ctx)`
- `updateEmployee(input, ctx)`
- `assignDepartment(employeeId, departmentId, ctx)`
- `changeEmploymentStatus(employeeId, status, ctx)`
- `assignManager(employeeId, managerEmployeeId, ctx)`
- `resolveWorkScheduleForEmployee(employeeId, targetDate, ctx)`

Required list-facing filters:
- search
- office
- job title
- employee status

HTTP surfaces implemented:
- `GET /api/tenant/employees`
- `POST /api/tenant/employees`
- `GET /api/tenant/employees/[employeeId]`
- `PATCH /api/tenant/employees/[employeeId]`

Tenant admin UI surfaces implemented:
- `/app/employees`
- `/app/employees/[employeeId]`
- tenant admin navigation entry under `Organization -> Employees`

## 5. Business Rules
- employee record is tenant-scoped
- employee record is distinct from user identity and membership
- department assignment must reference an active department
- office assignment must reference an active office when provided
- job title assignment must reference an active job-title setting when provided
- only tenant admin may create or manage employees in v1
- employee data must remain readable historically for downstream attendance/leave/reporting even after status changes
- employee detail must expose the resolved work schedule, assignment source, and schedule timezone once schedule assignment is active
- employee list is the primary management surface in v1
- add employee uses a right-side quick-create drawer in v1
- employee detail page is the full record view in v1
- employee create is the primary flow for optional tenant login access provisioning in v1
- employee create/edit must let tenant admins choose the allowed login methods explicitly:
  - Email and Password
  - Google
  - Microsoft
  - or any combination of these
- employee document behavior added later must be backward-compatible and additive, so existing records remain valid without migration or backfill
- document edits must preserve audit/history logs
- replacing a document must archive the prior file version rather than hard-delete it
- archived employee documents must be read-only history and must not be restorable in v1
- document deletion is not part of the employee document lifecycle in v1
- office and job-title values in employee create/edit must come from active settings catalogs in this pass
- manager authority for employee-level shift changes must be based on a real employee-manager relation, not `lineManagerName` text
- direct reporting managers may create or end employee-level work-schedule assignments for their direct reports in the schedule-assignment slice
- reporting-manager ESS capability is derived when an employee has one or more direct reports through `manager_employee_id`
- if login access is enabled during employee create/edit, the system must provision or reactivate Firebase identity and tenant membership, then link the employee to that membership
- if `Email and Password` is enabled, employee create/edit must create or update the Firebase user immediately and require a temporary password when password login is first enabled
- if `Google` or `Microsoft` is enabled, employee create/edit should approve that provider for the employee email even when no Firebase user exists yet
- provider-based access must be claimed on the first successful Google or Microsoft sign-in with the approved email
- provider sign-in must be rejected when the employee email is not pre-approved inside the tenant records
- if login access is disabled later, tenant login must be blocked through membership status while the employee record remains intact
- employee status must remain distinct from account state
- account state must be represented separately in persistence as:
  - `activated`
  - `need_invitation`
  - `disabled`
- employee-facing labels should prefer clearer UI wording:
  - `Access Granted`
  - `No Login Access`
  - `Access Disabled`

## 6. Failure Cases
- cross-tenant employee access -> not found
- invalid department assignment -> conflict/validation error
- duplicate employee email or code conflicts per tenant rules
- unauthorized employee management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- employee created
- employee updated
- department changed
- employment status changed

## 8. Tests Required
- tenant admin can create employee
- employee is linked to correct tenant and membership
- archived/invalid department assignment is rejected
- cross-tenant employee access is rejected
- employment status change preserves historical accessibility for downstream modules
- employee list supports search and filters
- add employee drawer can create employee and refresh list
- employee detail route loads correctly
- settings tab can disable linked login safely
- payroll tab renders placeholder without route failure
- employee documents tab loads configured categories and stored employee files
- resolved work schedule information loads correctly in employee detail
- direct manager authorization gates employee-level shift changes correctly once schedule assignment is live

## 9. SSOT Rule
Employee HR record code must follow this contract and remain distinct from identity and membership logic.

## 10. Implementation Notes
- v1 implementation includes employee list + drawer + detail flow, optional `employee_code`, optional `designation`, explicit visible employee status, explicit employment status, optional active-department link, and employee-driven login access provisioning
- employee UI in this pass consumes active `departments`, `offices`, and `job-titles` settings records as editor options; employee storage remains forward-compatible with later foreign-key migration
- employee email and employee code are unique per tenant
- downstream assignment rules already enforce active departments and same-tenant memberships
- `Employees` is the primary HR workflow; `Users and access` remains a secondary admin control panel for access review and maintenance
- employee create and employee detail now expose explicit allowed-login-method choices:
  - Email and Password
  - Google
  - Microsoft
- manager hierarchy begins in this slice with a real `manager_employee_id` relation so schedule-assignment authority does not depend on free-text manager names
- the same `manager_employee_id` relation is reused to derive manager-enhanced ESS navigation and dashboard capability without creating a separate manager membership role in v1
- employee detail tabs implemented in this pass:
  - `General`
  - `Job`
  - `Settings`
  - `Documents`
- employee `Documents` tab lifecycle extensions added later must preserve the existing records and flows while layering on edit, replace, archive, and history-only access for archived versions
- visible placeholder tabs in this pass:
  - `Payroll`
