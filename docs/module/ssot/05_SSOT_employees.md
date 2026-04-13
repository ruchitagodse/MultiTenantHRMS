# SSOT - employees Module
## Status: Draft

**Module:** `employees`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_memberships-users.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped employee HR records and the tenant-admin employee onboarding flow.

It owns:
- employee profile records
- linking employee records to memberships where applicable
- tenant-admin employee invite/create workflows in v1

It does not own:
- authentication token verification
- platform-admin tenant provisioning
- attendance, leave, or holiday calculations

## 2. v1 Scope
Employee module supports:
- create employee HR record
- invite/create employee within tenant
- assign department
- maintain employment profile state needed by downstream modules

Future-ready but deferred:
- bulk CSV import final design
- resignation workflows
- manager hierarchy

## 3. Data Ownership

Primary tables:
- `employees`

Minimum fields:
- `id`
- `tenant_id`
- `membership_id`
- `employee_code` if adopted
- `display_name`
- `email`
- `department_id`
- `designation`
- `employment_status`
- `created_at`
- `updated_at`

Minimum employment status values:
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

## 5. Business Rules
- employee record is tenant-scoped
- employee record is distinct from user identity and membership
- department assignment must reference an active department
- only tenant admin may create or manage employees in v1
- employee data must remain readable historically for downstream attendance/leave/reporting even after status changes
- invite/create flow must integrate with memberships-users module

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

## 9. SSOT Rule
Employee HR record code must follow this contract and remain distinct from identity and membership logic.
