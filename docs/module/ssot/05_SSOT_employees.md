# SSOT - employees Module
## Status: Implemented and Restructured

**Module:** `employees`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_work-schedules.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `04_PRD.md`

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
- employee detail hub tabs at `/app/employees/[employeeId]`:
  - `General`
  - `Personal`
  - `Employment`
  - `Compliance`
  - `Banking`
  - `Leave`
  - `Documents`
  - `Payroll`
  - `Exit`
  - `Settings`
  - `Schedule Override`
  - `Assets`
- create employee HR record
- create employee with optional tenant login access provisioning
- assign department
- maintain employment profile state needed by downstream modules
- separate employee status and account state presentation
- consume department, office, and job-title settings as tenant configuration sources
- provide the employee-side source record used by `/ess` capability checks and dashboard summaries
- employee document categories configured from Settings
- employee-profile document upload/list flows for employee-specific files
- employee-profile document multi-attachment edit, remove-attachment, archive, and history-log flows as an additive extension to the existing upload/list experience
- employee personal tab stores primary and secondary guardian contacts plus medical contact person name for emergency reachability
- employee personal tab stores guardian birth dates, marital status, and spouse contact details when married
- employee personal tab also stores structured medical-history fields for chronic conditions, medications, procedures, mental health, immunizations, tobacco, alcohol, exercise, wake-up time, sleep time, allergies, and medical notes
- employee general tab stores professional references as a repeatable typed JSON array so future references can be added without adding new columns or tables
- employee general address fields include structured current and commute addresses with street, landmark, city, district, state, postal code, and country
- employee general tab stores separate work and optional personal email addresses in the `Personal and contact info` section
- employee employment tab presents `one_year_salary_revision_date` as `Next salary revision date`
- the user-facing label describes the next expected salary revision and must not imply that the date is limited to a one-year cycle

Future-ready but deferred:
- bulk CSV import final design
- resignation workflows beyond the current exit details slice
- payroll expansion beyond the employee-detail administration slice
- employee document expiry/acknowledgement automation

## 3. Data Ownership

Primary tables:
- `employees`
- `employee_personal_details`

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
- `personal_email` (optional, stored on `employee_personal_details`)
- `timezone`
- `address`
- `professional_references` as a JSON array of typed reference objects
- `one_year_salary_revision_date` (optional next salary revision date)
- `created_at`
- `updated_at`

Implementation naming note:
- the application/API/import function and property convention remains `oneYearSalaryRevisionDate` for backward compatibility with the existing contract and persisted data
- changes to the display label do not require renaming the underlying function, API property, or database mapping unless a separate migration is approved

Visible employee status values in v1:
- `active`
- `onboarding`
- `probation`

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
- manager assignment through `createEmployee(input, ctx)` and `updateEmployee(input, ctx)` using `managerEmployeeId`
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
- employee detail page is the full record view in v1 and the primary hub for module-owned employee slices
- work email remains the employee identity/contact email on `employees.email`; personal email is an independent optional contact value on `employee_personal_details.personal_email`
- personal email must be trimmed, normalized to lowercase, and validated as an email address before persistence
- when personal email is invalid in the General tab, the field must receive focus, show a red border, and show the inline message `Invalid email`; the section must also show a human-readable validation error
- employee create is the primary flow for optional tenant login access provisioning in v1
- employee create/edit must let tenant admins choose the allowed login methods explicitly:
  - Email and Password
  - Google
  - Microsoft
  - or any combination of these
- employee document behavior added later must be backward-compatible and additive, so existing records remain valid and any schema rollout can use a non-destructive backfill when required
- document edits must preserve audit/history logs
- replacing a document must archive the prior file version rather than hard-delete it
- archived employee documents must be read-only history and must not be restorable in v1
- document deletion is not part of the employee document lifecycle in v1
- office and job-title values in employee create/edit must come from active settings catalogs in this pass
- manager authority for employee-level shift changes must be based on a real employee-manager relation, not `lineManagerName` text
- direct reporting managers may create or end employee-level work-schedule assignments for their direct reports in the schedule-assignment slice
- reporting-manager ESS capability is derived when an employee has one or more direct reports through `manager_employee_id`
- employee detail tab ownership is split across modules and must not duplicate each module's source-of-truth rules:
  - `General`, `Personal`, `Employment`, `Compliance`, `Banking`, and `Exit` remain owned by `employees`
  - `Leave` is a read/write employee-hub surface backed by `leave`
  - `Documents` is a read/write employee-hub surface backed by `employees`, `document-management`, and `hr-documents`
  - `Payroll` is an employee-level admin surface backed by `payroll-management`
  - `Schedule Override` is backed by `work-schedules`
  - `Assets` is backed by `asset-management`
  - `Settings` is backed by `employees` and membership/access state from `memberships-users`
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
- invalid personal email -> validation error; personal email may be left blank
- unauthorized employee management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- employee created
- employee updated
- department changed
- employment status changed

The current implementation emits employee audit events through application logging. These events must be routed through the durable shared audit writer before this requirement is considered complete.

## 8. Tests Required
- tenant admin can create employee
- employee is linked to correct tenant and membership
- archived/invalid department assignment is rejected
- cross-tenant employee access is rejected
- employment status change preserves historical accessibility for downstream modules
- employee list supports search and filters
- add employee drawer can create employee and refresh list
- employee detail route loads correctly
- personal tab persists primary guardian, secondary guardian, and medical contact person details
- General tab accepts and persists an optional personal email independently of work email
- invalid personal email shows field-level error styling and focus behavior
- general, personal, employment, compliance, banking, exit, and settings tabs each load and save without cross-tab state leakage
- leave tab loads balance and ledger state correctly
- employee documents tab loads configured categories and stored employee files
- employee documents tab preserves legacy single-file records while showing multi-file attachment history
- payroll tab loads salary assignment and payslip history correctly
- schedule override tab resolves the effective schedule and supports override end flow
- assets tab returns current and historical records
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
- employee detail tabs implemented in this pass are intentionally split by module ownership so the hub can stay thin while the source-of-truth contracts remain isolated
- the implemented employee detail hub also includes profile photo, statutory, banking, health, exit, payroll, payslip, asset, document, and schedule-override surfaces; these remain module-owned extensions of the employee record
- employee `Documents` tab lifecycle extensions added later must preserve the existing records and flows while layering on edit, replace, archive, attachment management, and history-only access for archived versions
- employee `Documents` tab attachment extensions must keep the parent document as the primary record while allowing multiple attachment rows, legacy backfill, and read-only archive history
- `Payroll` on the employee detail page is an active employee-admin surface, not a placeholder, and must stay aligned with the payroll module SSOT
- professional references are stored as a JSON array on the employee record, exposed through the General tab, and each item must validate to the typed reference shape before save:
  - `name`
  - `contactNumber`
  - `email`
  - `designation`
  - `organizationName`
