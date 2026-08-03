# SSOT - employee-bands Module
## Status: Implemented; durable audit integration pending

**Module:** `employee-bands`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `04_PRD.md`

## 1. Purpose
This module manages reusable tenant-scoped employee bands as an HR and compensation reference catalog.

It owns:
- employee band master create/update/list/archive operations
- active/archived state for reusable bands
- optional salary-range guidance metadata per band
- optional experience-range guidance metadata per band
- optional grade code and grade name metadata per band
- band-to-policy metadata used by employee and payroll administration
- historical band-change lineage when an employee moves from one band to another

It does not own:
- employee profile records themselves
- payroll period operations or payroll calculations
- job title catalog ownership
- promotion approval workflow

## 2. v1 Scope
Employee bands in the first pass support:
- band code
- band name
- optional description
- active/archived state
- optional minimum and maximum salary guidance
- optional minimum and maximum experience guidance
- optional grade code and grade name
- optional eligibility flags or policy notes for HR/admin reference
- employee count summary in admin list views
- employee band assignment and reassignment from employee-facing admin surfaces
- basic assignment history for audit and traceability

Later planned scope:
- compensation-rule automation by band
- leave/benefit policy linkage by band
- job family or broader level hierarchy metadata beyond the basic grade fields
- approval workflow for controlled band changes

## 3. Data Ownership

Primary tables:
- `employee_bands`
- `employee_band_assignments`

Minimum `employee_bands` fields:
- `id`
- `tenant_id`
- `code`
- `name`
- `description`
- `status`
- `min_salary` (optional)
- `max_salary` (optional)
- `min_experience_years` (optional)
- `max_experience_years` (optional)
- `grade_code` (optional)
- `grade_name` (optional)
- `metadata_json` (optional)
- `created_at`
- `updated_at`

Minimum `employee_band_assignments` fields:
- `id`
- `tenant_id`
- `employee_id`
- `employee_band_id`
- `effective_from`
- `effective_to` (optional)
- `reason` (optional)
- `changed_by_membership_id`
- `created_at`
- `updated_at`

Notes:
- the current employee-facing profile may cache the current `employee_band_id` for fast reads if implementation needs it, but assignment lineage remains the source of truth
- `metadata_json` is reserved for future non-authoritative references such as benefit notes, internal level labels, or reporting tags

## 4. Interface Contracts

Required behaviors:
- `listEmployeeBands(tenantId, ctx)`
- `createEmployeeBand(input, ctx)`
- `updateEmployeeBand(input, ctx)`
- `archiveEmployeeBand(employeeBandId, tenantId, ctx)`
- `getEmployeeBandById(employeeBandId, tenantId, ctx)`
- `assignEmployeeBand(input, ctx)`
- `listEmployeeBandHistory(employeeId, ctx)`
- `getCurrentEmployeeBand(employeeId, ctx)`

Required tenant API surfaces:
- `GET /api/tenant/employee-bands`
- `POST /api/tenant/employee-bands`
- `GET /api/tenant/employee-bands/[employeeBandId]`
- `PATCH /api/tenant/employee-bands/[employeeBandId]`
- `DELETE /api/tenant/employee-bands/[employeeBandId]`
- `GET /api/tenant/employees/[employeeId]/band-history`
- `POST /api/tenant/employees/[employeeId]/band-history`

Required tenant admin UI surfaces:
- `/app/settings/employee-bands`
- band add/edit drawer or modal in the settings workspace
- employee band assignment surface within employee administration

## 4A. UI Surface Placement

This section defines where employee-band UI should live so master-data setup, employee administration, payroll setup, and reporting remain separated by responsibility.

### Settings surfaces
Use tenant settings for reusable band master data and cross-module reference configuration.

Settings should own:
- Employee Band master list
- create/edit/archive band actions
- salary-range guidance for each band
- experience-range guidance for each band
- grade code and grade name for each band
- reference notes or policy metadata that describe a band

Settings should not own:
- employee create/edit as a whole
- promotion workflows
- employee-specific band history review beyond lightweight drill-through
- monthly payroll operations

Recommended route direction:
- `/app/settings/employee-bands`

Recommended navigation placement:
- tenant shell group `System`
- menu item label `Employee Bands`
- position adjacent to `Job Titles` and before `Work Schedule` so organization structure and people-level master data stay grouped

### Employee admin surfaces
Use employee detail or employee create/edit flows for assigning a band to a person.

Employee administration should own:
- current employee band selection
- effective-date change when the employee moves to a new band
- employee-level band history timeline

Recommended route direction:
- employee create/edit field in `/app/employees`
- employee detail `Employment` or `Payroll` slice at `/app/employees/[employeeId]`

### Payroll settings surfaces
Use payroll settings only for compensation configuration that references a band; do not make payroll settings the owner of the band catalog.

Payroll settings may later consume:
- default salary structures by band
- reporting or validation views that compare assigned salary structure versus assigned band

Payroll settings should not own:
- band create/update/archive operations

### Work / reporting surfaces
Use work or reporting surfaces for operational analytics only.

Work or reports may later show:
- headcount by band
- salary distribution by band
- promotions or movement by band

They should not own:
- master-data editing for bands

## 5. Business Rules
- employee bands are tenant-scoped
- band code must be unique within a tenant
- band name should be unique within a tenant
- archived bands cannot be assigned in new employee flows
- archived bands remain visible in historical employee-band history
- minimum salary cannot exceed maximum salary when both are present
- minimum experience cannot exceed maximum experience when both are present
- employee assignment to a band must always reference an active band at the time of assignment
- employee band change history must be preserved even if the band is later archived
- employee-band ownership stays separate from job-title ownership; a job title may exist without a band and a band may contain multiple job titles
- payroll may validate or display band guidance, but authoritative payroll calculation continues to rely on salary assignments and payroll configuration, not the band record alone
- tenant admins can manage employee bands in v1
- platform-admin sessions may manage employee bands only through an explicitly authorized platform workflow

## 6. Failure Cases
- duplicate band code in tenant -> conflict
- duplicate band name in tenant -> conflict
- invalid salary range where minimum exceeds maximum -> validation error
- invalid experience range where minimum exceeds maximum -> validation error
- cross-tenant band lookup -> not found
- assignment to archived band -> conflict
- unauthorized management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- employee band created
- employee band updated
- employee band archived
- employee band assigned to employee
- employee band changed for employee

## 8. Dependency Notes
- employees should consume active employee bands as a reusable settings catalog rather than storing free-text-only band values
- payroll-management may later consume employee bands as a reference dimension for salary-structure recommendations or validation, but payroll remains the calculation authority
- job titles, bands, and salary structures must remain separate modules even when future UX cross-links them

## 9. Tests Required
- tenant admin can create an employee band
- duplicate band code is rejected
- duplicate band name is rejected
- invalid salary range is rejected
- invalid experience range is rejected
- tenant admin can archive an employee band
- archived employee band cannot be assigned in employee flows
- existing employee band history remains readable after archive
- employee band assignment creates effective-dated history
- cross-tenant employee band access is rejected

## 10. SSOT Rule
Employee-band management code must follow this contract. If future implementation collapses band behavior into job titles, payroll settings, or employee free-text fields, this document and the affected module SSOTs must be updated together before implementation.
