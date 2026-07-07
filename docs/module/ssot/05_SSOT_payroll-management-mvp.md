# SSOT - payroll-management MVP Module
## Status: Proposed

**Module:** `payroll-management`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_job-titles.md`, `module/ssot/05_SSOT_ess-portal.md`, `04_PRD.md`

## 1. Purpose
This module manages the first production-ready payroll slice for tenant-scoped monthly salary processing.

It owns:
- payroll periods and payroll run lifecycle
- salary component master and salary structure definition
- employee salary assignment
- monthly payroll input snapshotting
- payroll calculation for fixed earnings, variable inputs, LOP impact, and core deductions
- payslip generation and payroll result storage

It does not own:
- raw employee profile source records
- raw attendance capture
- leave request approval workflow
- full India statutory compliance file generation in MVP
- final settlement workflow in MVP
- bank transfer execution itself

## 2. MVP Scope
Payroll MVP supports:
- payroll period creation and status tracking
- salary component master
- salary structure master
- employee salary assignment
- monthly attendance/leave/LOP summary input ingestion
- variable payroll input capture
- draft payroll run
- review-ready payroll result generation
- payroll finalize/lock
- payslip generation and employee ESS visibility

Tenant/admin behavior:
- tenant admin or payroll operator can define salary components
- tenant admin or payroll operator can define salary structures
- tenant admin or payroll operator can assign salary structures to employees
- payroll run can calculate payroll from fixed salary + monthly inputs
- payroll run can consume payable-days / LOP summary instead of raw attendance sessions
- payroll can be reviewed before finalization
- finalized payroll remains locked unless an explicit rerun/unlock flow is introduced later

MVP statutory scope:
- architecture must be ready for India statutory rules
- MVP may support limited deductions such as employee PF, PT placeholder support, and basic TDS-ready fields only if approved during implementation
- full tax declaration, Form 16, ECR, ESI returns, and advanced compliance exports are out of MVP scope

## 3. Data Ownership

Primary tables:
- `payroll_periods`
- `salary_components`
- `salary_structures`
- `salary_structure_components`
- `employee_salary_assignments`
- `payroll_runs`
- `payroll_run_employees`
- `payroll_inputs`
- `payslips`

Minimum `payroll_periods` fields:
- `id`
- `tenant_id`
- `period_label`
- `period_year`
- `period_month`
- `start_date`
- `end_date`
- `status`
- `attendance_frozen_at` (optional)
- `variable_input_frozen_at` (optional)
- `finalized_at` (optional)
- `created_at`
- `updated_at`

Minimum `salary_components` fields:
- `id`
- `tenant_id`
- `name`
- `code`
- `component_type` (`earning` or `deduction`)
- `calculation_mode` (`fixed`, `formula`, `input_based`)
- `is_taxable`
- `is_proratable`
- `is_active`
- `created_at`
- `updated_at`

Minimum `salary_structures` fields:
- `id`
- `tenant_id`
- `name`
- `description`
- `is_active`
- `created_at`
- `updated_at`

Minimum `salary_structure_components` fields:
- `id`
- `salary_structure_id`
- `salary_component_id`
- `amount_or_percent`
- `value_mode`
- `sort_order`

Minimum `employee_salary_assignments` fields:
- `id`
- `tenant_id`
- `employee_id`
- `salary_structure_id`
- `effective_from`
- `effective_to` (optional)
- `monthly_ctc` (optional)
- `monthly_gross`
- `is_active`
- `created_at`
- `updated_at`

Assignment-owned input-based values:
- employee recurring input-based component values belong to the employee salary assignment lineage
- payroll UI may display those values read only for review, but they are not re-captured as monthly `payroll_inputs`
- per payroll editable values remain separate and are stored only as period-specific payroll inputs

Minimum `payroll_runs` fields:
- `id`
- `tenant_id`
- `payroll_period_id`
- `status`
- `run_type`
- `created_by_membership_id`
- `reviewed_by_membership_id` (optional)
- `finalized_by_membership_id` (optional)
- `created_at`
- `updated_at`

Minimum `payroll_run_employees` fields:
- `id`
- `payroll_run_id`
- `employee_id`
- `attendance_summary_json`
- `earnings_total`
- `deductions_total`
- `net_pay`
- `status`
- `created_at`
- `updated_at`

Minimum `payroll_inputs` fields:
- `id`
- `tenant_id`
- `payroll_period_id`
- `employee_id`
- `input_type`
- `amount_or_value`
- `notes` (optional)
- `created_at`
- `updated_at`

Minimum `payslips` fields:
- `id`
- `tenant_id`
- `payroll_period_id`
- `employee_id`
- `payroll_run_employee_id`
- `gross_earnings`
- `total_deductions`
- `net_pay`
- `published_at` (optional)
- `created_at`
- `updated_at`

Minimum supported payroll period statuses:
- `open`
- `attendance_frozen`
- `input_frozen`
- `draft_calculated`
- `approved`
- `finalized`

## 4. Interface Contracts

Required behaviors:
- `listPayrollPeriods(tenantId, ctx)`
- `createPayrollPeriod(input, ctx)`
- `freezePayrollAttendance(periodId, ctx)`
- `freezePayrollInputs(periodId, ctx)`
- `listSalaryComponents(tenantId, ctx)`
- `createSalaryComponent(input, ctx)`
- `updateSalaryComponent(input, ctx)`
- `listSalaryStructures(tenantId, ctx)`
- `createSalaryStructure(input, ctx)`
- `updateSalaryStructure(input, ctx)`
- `assignEmployeeSalaryStructure(input, ctx)`
- `capturePayrollInput(input, ctx)`
- `runPayrollCalculation(periodId, ctx)`
- `reviewPayrollRun(runId, ctx)`
- `finalizePayrollRun(runId, ctx)`
- `getEmployeePayslips(employeeId, ctx)`

Required tenant API surfaces:
- `GET /api/tenant/payroll/periods`
- `POST /api/tenant/payroll/periods`
- `POST /api/tenant/payroll/periods/[periodId]/freeze-attendance`
- `POST /api/tenant/payroll/periods/[periodId]/freeze-inputs`
- `GET /api/tenant/payroll/salary-components`
- `POST /api/tenant/payroll/salary-components`
- `PATCH /api/tenant/payroll/salary-components/[componentId]`
- `GET /api/tenant/payroll/salary-structures`
- `POST /api/tenant/payroll/salary-structures`
- `PATCH /api/tenant/payroll/salary-structures/[structureId]`
- `POST /api/tenant/payroll/salary-assignments`
- `POST /api/tenant/payroll/inputs`
- `POST /api/tenant/payroll/periods/[periodId]/run`
- `POST /api/tenant/payroll/runs/[runId]/finalize`
- `GET /api/tenant/payroll/runs/[runId]`

Required ESS API/UI surfaces:
- `GET /api/ess/profile/payslips`
- ESS payslip list/download surface under `/ess/profile` or dedicated `/ess/payroll`

## 4A. UI Surface Placement

This section defines where payroll UI should live so master-data setup, operational processing, employee-level administration, and ESS self-service do not get mixed together.

### Settings surfaces
Use tenant settings for configuration and reusable master data only.

Settings should own:
- Salary Component Master
- Salary Structure Master
- payroll policy/configuration that applies tenant-wide in MVP

Settings should not own:
- monthly payroll processing
- payroll period operations
- payroll run review/finalization
- employee payslip consumption

### Work / operational navigation surfaces
Use main work navigation for recurring payroll operations and monthly processing lifecycle.

Work navigation should own:
- Payroll dashboard
- Payroll periods list/detail
- Attendance freeze action
- Variable input freeze action
- Variable input capture/import surface if operated centrally
- Payroll run calculation
- Payroll review
- Payroll approval/finalization
- Payslip publish/release operation if separate from finalization

Payroll period workspace flow in MVP:
- attendance stage shows the finalized attendance report handoff, frozen summary, and the freeze action that moves payroll forward
- adjustment stage shows input-based salary components grouped into per payroll and employee recurring sets
- employee recurring rows are view-only and must show the saved assignment value, not a monthly capture editor
- per payroll rows may open an editable drawer for the current period amount, capped by any saved limit for that component
- preview stage is downstream of the frozen attendance and frozen input checkpoints

Recommended route direction in MVP:
- `/app/payroll`
- `/app/payroll/periods`
- `/app/payroll/periods/[periodId]`
- `/app/payroll/runs/[runId]`

### Employee detail admin surfaces
Use employee detail pages for employee-specific payroll administration, not tenant-wide configuration.

Employee detail should own:
- employee salary assignment
- salary structure history for the employee
- employee payroll snapshot/history summary if approved in UI

Recommended route direction in MVP:
- employee detail tab `Payroll` at `/app/employees/[employeeId]`

### ESS surfaces
Use ESS for employee-facing payroll outputs only in MVP.

ESS should own:
- payslip list
- payslip download/view

Recommended route direction in MVP:
- `/ess/profile` payroll/payslip section, or
- dedicated `/ess/payroll` if product later wants a standalone payroll self-service area

## 5. Business Rules
- payroll is tenant-scoped
- payroll must consume employee source data from the employees module, not duplicate employee identity
- payroll must consume summarized attendance/leave/LOP inputs, not directly depend on raw attendance session math during final calculation
- salary structures must be effective-dated through employee salary assignments
- payroll periods must be uniquely identifiable by tenant + month + year
- a finalized payroll period must be treated as locked in MVP
- source changes after finalization must not silently mutate finalized payroll results
- attendance freeze and variable-input freeze are explicit payroll workflow checkpoints
- employee recurring input-based component values must be read from assignment-owned data and shown read only in payroll UI
- per payroll manual input capture must remain period-specific and separate from assignment-owned recurring values
- payslip data must reflect the finalized payroll result for the employee and period
- payroll calculations must remain reproducible from stored run inputs
- MVP should support configurable component-based salary structure, not hardcoded fixed Indian salary headings only
- proration for payable days / LOP must be based on frozen payroll input summary, not mutable live attendance

## 6. Failure Cases
- duplicate payroll period for same tenant + month + year -> conflict
- payroll run attempted without frozen prerequisites when policy requires freeze -> conflict
- payroll finalized without draft calculation -> conflict
- cross-tenant payroll access -> not found
- employee salary assignment missing for payroll employee -> validation error / partial-run failure handling
- finalized payroll modification attempt -> conflict

## 7. Audit Requirements
Audit events required for:
- payroll period created
- attendance freeze completed
- input freeze completed
- salary structure assigned to employee
- payroll run calculated
- payroll run finalized
- payslip published if publication is separate

## 8. Tests Required
- tenant admin can create payroll period
- duplicate payroll period is rejected
- tenant admin can create salary components and structures
- employee salary assignment resolves by effective date
- payroll input capture stores variable inputs correctly
- payroll run calculates fixed + variable + LOP-adjusted results correctly
- finalized payroll remains locked
- ESS employee can view only own payslips
- cross-tenant payroll access is rejected

## 9. SSOT Rule
This MVP SSOT is the implementation source of truth for the first production payroll slice. Any broader payroll capability that exceeds this contract must be defined in the continuation SSOT before implementation.

## 10. Implementation Notes
- build payroll around frozen monthly input summaries, not around live recalculation from raw operational records
- keep salary components configurable from day one
- use effective-dated salary assignments so historical payroll remains reproducible
- treat India statutory support in MVP as architecture-ready but intentionally limited
- use the continuation document `05_SSOT_payroll-management-continuation.md` for features beyond MVP
- follow the UI placement contract in `4A. UI Surface Placement` so payroll setup does not get mixed with payroll operations or ESS
