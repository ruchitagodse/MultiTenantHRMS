# SSOT - payroll-management MVP Module
## Status: Implemented, including salary revision lineage and history UI; durable audit integration pending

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
- salary-component-level proration divisor configuration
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
- tenant admin can define salary components in current v1
- tenant admin can define salary structures in current v1
- tenant admin can assign salary structures to employees in current v1
- payroll run can calculate payroll from fixed salary + monthly inputs
- payroll run can consume payable-days / LOP summary instead of raw attendance sessions
- each proratable salary component can use Calendar Days, Working Days, or Fixed 30 Days as its divisor method
- payroll can be reviewed before finalization
- finalized payroll remains locked unless an explicit rerun/unlock flow is introduced later
- a separate `payroll_operator` role is deferred until the planned RBAC expansion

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
- `proration_method` (`calendar_days`, `working_days`, `fixed_30_days`); required when `is_proratable = true`, otherwise ignored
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
- `supersedes_assignment_id` (optional; required for salary revision rows, unique, self-references the immediately previous assignment, and uses `ON DELETE RESTRICT`)
- `band_snapshot_json` (optional immutable display snapshot containing the selected band id, code, name, grade, and salary range; intentionally not a live foreign key)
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
- `getPayrollPeriodDetail(periodId, ctx)`
- `deletePayrollPeriod(periodId, ctx)`
- `freezePayrollAttendance(periodId, ctx)`
- `recalculatePayrollAttendance(periodId, ctx)`
- `restorePayrollCheckpoint(periodId, ctx)`
- `freezePayrollInputs(periodId, ctx)`
- `listSalaryComponents(tenantId, ctx)`
- `createSalaryComponent(input, ctx)`
- `updateSalaryComponent(input, ctx)`
- `listSalaryStructures(tenantId, ctx)`
- `createSalaryStructure(input, ctx)`
- `updateSalaryStructure(input, ctx)`
- `assignEmployeeSalaryStructure(input, ctx)`
- `updateEmployeeSalaryAssignment(input, ctx)`
- `reviseEmployeeSalaryAssignment(input, ctx)`
- `deleteEmployeeSalaryAssignment(assignmentId, ctx)`
- `capturePayrollInput(input, ctx)`
- `deletePayrollInput(inputId, ctx)`
- `runPayrollCalculation(periodId, ctx)`
- `reviewPayrollRun(runId, ctx)`
- `finalizePayrollRun(runId, ctx)`
- `getEmployeePayslips(employeeId, ctx)`

Required tenant API surfaces:
- `GET /api/tenant/payroll/periods`
- `POST /api/tenant/payroll/periods`
- `GET /api/tenant/payroll/periods/[periodId]`
- `DELETE /api/tenant/payroll/periods/[periodId]`
- `POST /api/tenant/payroll/periods/[periodId]/freeze-attendance`
- `POST /api/tenant/payroll/periods/[periodId]/recalculate-attendance`
- `POST /api/tenant/payroll/periods/[periodId]/restore-checkpoint`
- `POST /api/tenant/payroll/periods/[periodId]/freeze-inputs`
- `GET /api/tenant/payroll/salary-components`
- `POST /api/tenant/payroll/salary-components`
- `PATCH /api/tenant/payroll/salary-components/[componentId]`
- `GET /api/tenant/payroll/salary-structures`
- `POST /api/tenant/payroll/salary-structures`
- `PATCH /api/tenant/payroll/salary-structures/[structureId]`
- `POST /api/tenant/payroll/salary-assignments`
- `PATCH /api/tenant/payroll/salary-assignments/[assignmentId]`
- `POST /api/tenant/payroll/salary-assignments/[assignmentId]/revise`
- `DELETE /api/tenant/payroll/salary-assignments/[assignmentId]`
- `POST /api/tenant/payroll/inputs`
- `DELETE /api/tenant/payroll/inputs`
- `POST /api/tenant/payroll/periods/[periodId]/run`
- `POST /api/tenant/payroll/runs/[runId]/review`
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
- salary structure and salary revision history for the employee
- the `Revise Salary` action for the current open-ended assignment; this action remains available without enabling general tab edit mode
- a salary revision side drawer with current-assignment context, ending-month selection, calculated next-month effective date, salary structure selection, stored/current band context, gross/CTC and recurring values, component preview, estimated payslip preview, and final revision summary
- a compact accordion history in which each row shows the structure, effective range, and gross amount before expansion, with CTC, frozen band snapshot, recurring values, and permitted actions inside the expanded content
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
- an initial salary assignment may start on any valid business date
- a salary revision must preserve the previous assignment row, link to it through `supersedes_assignment_id`, close it on the selected month end, and start on the first day of the following month
- a salary revision must start exactly one calendar day after the assignment it supersedes ends
- assignments that have ended or participate in a revision chain are immutable history and cannot be edited or deleted through the payroll assignment APIs
- active salary-assignment date ranges for the same employee must never overlap; assignment mutations serialize per tenant and employee with a PostgreSQL transaction advisory lock and repeat the overlap check inside that transaction
- salary revisions may retain a frozen band snapshot for historical display, but employee bands remain a separate reference module and do not become payroll calculation authority
- an initial assignment snapshots the employee's current band when available; a revision snapshots an explicitly selected active band, or inherits the previous assignment's stored snapshot when no new band is selected
- band edits made later in the employee-band module must not rewrite historical salary-assignment snapshots
- payroll processing resolves the single active salary assignment effective on the payroll period end date; salary revisions do not create mid-month payroll segments because revisions are restricted to month boundaries
- payroll periods must be uniquely identifiable by tenant + month + year
- a finalized payroll period must be treated as locked in MVP
- source changes after finalization must not silently mutate finalized payroll results
- attendance freeze and variable-input freeze are explicit payroll workflow checkpoints
- payroll attendance comes from the saved attendance report (`attendance_report_days`, with HR adjustments applied), not from a fresh live calculation; the report rules are owned by `module/ssot/05_SSOT_reports-attendance.md`
- the saved report is read only after the payroll month has ended; before that, approving or freezing attendance is a conflict
- approving attendance from the report page (`finalizePayrollAttendanceForMonth`) creates the payroll period if needed, brings the saved report up to date with a full sync (every employee, so nobody such as a new joiner is missed), and stores the attendance summaries; it does not lock the report
- freezing attendance (`freezePayrollAttendance`) brings the saved report up to date with a full sync, locks it (`attendance_report_periods.status = finalized`), re-checks that no change arrived during the sync (unlock and retry up to three times, then conflict), and stores the attendance summaries; it also fails while any attendance session is still open (missing checkout), naming the employees and dates
- if freezing attendance fails after the report was locked, the report is reopened so it never stays locked without a frozen payroll period
- restoring the checkpoint, deleting a payroll period, and a failed freeze reopen the saved report; reopening marks the month as changed for everyone so the next sync recalculates all employees
- a locked report takes no updates; attendance, leave, holiday, or schedule changes made while it is locked only mark the month as changed, and if the month is marked changed after being locked, payroll refuses to continue until the checkpoint is restored
- the attendance report may be synced, adjusted, and have adjustments removed only while the payroll period for that month is `open`
- `payroll_periods.has_stored_attendance_grid` is true when payroll kept its own copy of the attendance grid for a frozen month (older months); such months are displayed from that copy, and newer frozen months are displayed from the locked saved report
- employee recurring input-based component values must be read from assignment-owned data and shown read only in payroll UI
- per payroll manual input capture must remain period-specific and separate from assignment-owned recurring values
- payslip data must reflect the finalized payroll result for the employee and period
- payroll calculations must remain reproducible from stored run inputs
- MVP should support configurable component-based salary structure, not hardcoded fixed Indian salary headings only
- proration for payable days / LOP must be based on frozen payroll input summary, not mutable live attendance
- proration method is owned by the salary component, not by the payroll period or salary structure
- non-proratable components are credited at their calculated amount and do not receive LOP proration
- a component's proration method must be snapshotted into the payroll run result so later component-master edits cannot change a draft or finalized result
- attendance LOP represents unpaid absence only while the employee is in service during the payroll period
- for an employee who joins after the payroll-period start and on or before the payroll-period end, attendance eligibility starts on the employee's join date
- dates before a mid-month join date are pre-joining non-service days; they must not be counted or displayed as attendance LOP
- mid-month joining proration must use a separate joining adjustment / salary-eligible-day value so removing pre-joining dates from LOP cannot result in a full-month salary
- employees whose join date is on or before the payroll-period start continue through the existing full-month attendance and LOP calculation without a joining adjustment

### 5A. Salary-assignment revision and history contract

The salary revision workflow is separate from direct editing of an unrevised current assignment.

Required revision behavior:

- only the current active, open-ended assignment may be revised
- an assignment that already has a successor may not be revised again
- the client submits `effectiveEndMonth` in `YYYY-MM` form rather than a free-form end date
- the service converts the selected month into the previous row's last calendar day and the new row's first calendar day; for example, selecting June 2026 produces `2026-06-30` and `2026-07-01`
- the previous assignment is updated in place only to set `effective_to`; its structure, amounts, recurring values, and stored band snapshot remain preserved
- the new assignment stores the selected structure, new gross/CTC, a new set of recurring assignment values, the band snapshot, and `supersedes_assignment_id`
- revision creation and previous-row closure occur in one database transaction
- creation, update, and revision operations acquire the same tenant-and-employee PostgreSQL transaction advisory lock before checking overlaps, preventing concurrent requests from both passing a stale overlap check
- the overlap rule uses inclusive ranges: another active row overlaps when its start is on or before the candidate end and it has no end or ends on or after the candidate start
- the advisory lock and transactional overlap query are the database-backed concurrency boundary; the schema does not currently use a PostgreSQL exclusion constraint
- revision reason, a dedicated revision-created-by column, band foreign-key linkage, cancellation state, and a separate superseded status are not part of this contract; lineage and effective dates represent revision history, while the normal application audit event records the acting membership

The `POST /api/tenant/payroll/salary-assignments/[assignmentId]/revise` request contains:

- `effectiveEndMonth`
- `salaryStructureId`
- optional `employeeBandId`
- `monthlyGross`
- optional `monthlyCtc`
- `recurringInputValues`

The employee payroll response must expose each assignment's `supersedesAssignmentId` and `bandSnapshot`, plus the active employee-band choices and the employee's current band for clear UI comparison.

### 5B. Salary-component proration methods

For each earning component with `is_proratable = true`, payroll calculates the LOP reduction using the component's configured method:

`component LOP reduction = component proration base × (component LOP days ÷ component divisor)`

The component proration base is the component's credited/calculated monthly amount before LOP reduction. The `is_proratable` rule applies uniformly to fixed, formula, and input-based earning components. For input-based components, payroll must use the actual frozen credited value for the period; an input-based component marked `is_proratable = true` must not be excluded merely because its calculation mode is `input_based`.

Supported methods:

- `calendar_days`: divisor is the number of calendar days in the payroll period month, including weekly offs and holidays: 28, 29, 30, or 31. `component LOP days` must use the frozen calendar-day LOP count defined by the tenant's attendance/payroll policy.
- `working_days`: divisor is the frozen scheduled payable working-day count for the employee and period, after applicable weekly offs and holidays. `component LOP days` uses the corresponding frozen working-day LOP count. This is the current implementation behavior.
- `fixed_30_days`: divisor is always 30. `component LOP days` uses the frozen payroll LOP-day count selected by the tenant policy; the denominator never changes with the month length.

The payroll input snapshot must retain, at minimum:

- calendar-day count for the period
- scheduled working-day count after holidays and weekly offs
- calendar-day payable/LOP counts where Calendar Days is enabled
- working-day payable/LOP counts where Working Days is enabled
- the policy and component method used to select the numerator and denominator
- employee employment-window start and end dates used by the frozen summary
- pre-joining non-service days, stored separately from attendance LOP
- method-specific salary-eligible days for a mid-month joiner

When a tenant has not configured a method for an existing proratable component, migration must assign `working_days` to preserve current results. New components should default to `working_days`, while the UI must make the method visible and editable.

### 5C. Mid-month joining employment window

This rule applies only when an employee's join date falls after the payroll-period start and on or before the payroll-period end. It does not change the existing calculation for employees who were already in service at the start of the period.

For a qualifying mid-month joiner:

- `employment_window_start = max(payroll_period_start, employee_join_date)`
- `employment_window_end = payroll_period_end`
- attendance present days, paid leave, holidays, weekly offs, scheduled working days, payable days, and LOP must be evaluated only inside that employment window
- actual attendance LOP is the unpaid eligible absence inside the employment window; it excludes every date before `employment_window_start`
- dates from payroll-period start through the day before the join date are `pre_joining_non_service_days`
- pre-joining non-service days may be retained as joining-adjustment information for proration and explanation, but must not be added to or labelled as attendance LOP
- payroll must retain both the full-period method divisor and the employee's method-specific salary-eligible days; these values have different meanings and must not overwrite one another

Method-specific treatment for a mid-month joiner:

- `calendar_days`: the divisor remains the actual calendar-day count of the payroll month; the salary-eligible numerator includes payable calendar days from the join date through month-end, including payable weekly offs and holidays, and excludes actual LOP inside that window
- `fixed_30_days`: the divisor remains 30; the salary-eligible numerator includes payable calendar days from the join date through month-end, including payable weekly offs and holidays, and excludes actual LOP inside that window; the credited component amount must not exceed its full monthly amount
- `working_days`: the divisor remains the full payroll month's frozen scheduled working-day divisor; the salary-eligible numerator includes payable scheduled working days from the join date through month-end and excludes actual working-day LOP inside that window

For a mid-month joiner, a proratable earning component uses:

`component payable amount = component proration base × (method-specific salary-eligible days ÷ component divisor)`

This joining calculation is separate from the existing full-month LOP-deduction calculation. Non-proratable components continue to follow their existing rule.

Required frozen-summary and payslip/review fields for a mid-month joiner:

- employment-window start and end
- full-period calendar days and method divisor
- eligible scheduled working days inside the employment window
- present days, paid leave, payable weekly offs, and payable holidays inside the employment window
- actual LOP days inside the employment window
- pre-joining non-service days / joining adjustment
- method-specific salary-eligible days used in each prorated component calculation

The user-facing payroll summary and payslip must label these values distinctly. Pre-joining non-service days must never be presented as LOP.

Acceptance examples for `fixed_30_days`:

- July 1-31, employee joins July 27 and has no absence from July 27-31: employment-window days `5`, actual LOP `0`, pre-joining non-service days `26`, salary-eligible days `5`, and proratable earnings `5/30` of the monthly component amount
- July 1-31, employee is in service for the full month with 30 payable days and 1 actual LOP day: no joining adjustment; the existing deduction remains `1/30`, producing `29/30` of the monthly proratable amount
- February with 28 calendar days, employee is in service for the full month with 2 actual LOP days: no joining adjustment; the existing deduction remains `2/30`, producing `28/30` of the monthly proratable amount

The mid-month joining rule does not change exit-date handling. Any change to exit proration requires a separately approved policy update.

### 5D. Configuration and calculation plan

Implementation sequence:

1. Add a `proration_method` enum/field to `salary_components`, with validation that the value is one of Calendar Days, Working Days, or Fixed 30 Days.
2. Add the method to salary-component create/update APIs, settings UI, component list/detail views, audit payloads, and permission checks.
3. Extend the frozen attendance/payroll summary to calculate and persist the basis-specific day metrics required by the enabled methods. Do not recalculate these from live attendance during payroll run calculation.
4. Replace the single global `payableDays / workingDays` ratio with per-component proration resolution. Each component line must carry its method, divisor, numerator, base amount, and resulting LOP reduction.
5. Snapshot the resolved proration metadata in `payroll_run_employees.calculation_summary_json` and expose it in payroll review and payslip calculation detail.
6. Backfill existing components to `working_days`, verify historical/draft runs, and prevent finalized results from being recalculated silently.

Remaining explicit policy decisions required before implementation:

- how last-working-date / exit proration contributes to each basis-specific numerator; the mid-month joining rule above does not decide exit treatment
- rounding precision and whether rounding occurs per component or only on the final payroll total

## 6. Failure Cases
- duplicate payroll period for same tenant + month + year -> conflict
- payroll run attempted without frozen prerequisites when policy requires freeze -> conflict
- payroll finalized without draft calculation -> conflict
- cross-tenant payroll access -> not found
- employee salary assignment missing for payroll employee -> validation error / partial-run failure handling
- finalized payroll modification attempt -> conflict

The current implementation emits payroll audit events through application logging. These events must be routed through the durable shared audit writer before the audit requirement is considered complete.

## 7. Audit Requirements
Audit events required for:
- payroll period created
- attendance freeze completed
- input freeze completed
- salary structure assigned to employee
- salary assignment revised, including the new assignment id and the superseded assignment id
- salary assignment updated or deleted where permitted
- payroll run calculated
- payroll run finalized
- payslip published if publication is separate

## 8. Tests Required
- tenant admin can create payroll period
- duplicate payroll period is rejected
- tenant admin can create salary components and structures
- employee salary assignment resolves by effective date
- initial salary assignments accept a valid non-month-boundary start date
- a June revision closes the previous assignment on June 30 and starts the successor on July 1
- a revision preserves the previous row and links the new row through `supersedes_assignment_id`
- a revision rejects an ended assignment, an assignment with an existing successor, an ending month before the assignment starts, and any competing assignment in or after the new effective month
- concurrent salary-assignment mutations for the same tenant and employee serialize before the overlap check
- overlapping inclusive date ranges are rejected for initial create and permitted direct-update flows
- selecting a band stores an immutable JSON snapshot; omitting a new band on revision carries forward the previous snapshot
- revised/historical rows cannot be edited or deleted, while an unrevised open assignment retains the permitted direct-edit/delete behavior
- payroll for a month resolves the assignment effective on that period's end date and does not split a month into revision segments
- `Revise Salary` remains usable outside general employee-tab edit mode
- salary assignment history is collapsed by default and expands one assignment row at a time
- the revision drawer derives and disables the new effective date, previews the selected components and estimated payslip, and identifies both the stored snapshot and current employee band
- payroll input capture stores variable inputs correctly
- payroll run calculates fixed + variable + LOP-adjusted results correctly
- each proration method calculates the expected divisor for 28/29/30/31-day months
- fixed, formula, and input-based components marked `is_proratable` are included in the LOP base using their actual credited values
- proratable and non-proratable components in the same salary structure calculate independently
- component methods remain reproducible after salary-component configuration changes
- calendar-day, working-day, paid-leave, holiday, joining, and exit edge cases are covered
- mid-month joiner working days, holidays, weekly offs, paid leave, payable days, and actual LOP are evaluated only from the join date through period end
- dates before a mid-month join date are retained as pre-joining non-service days and never included in attendance LOP
- July 27 joining in a 31-day month with no absence produces 5 salary-eligible days, 0 actual LOP, 26 pre-joining non-service days, and `5/30` earnings under Fixed 30 Days
- a full-month July employee with 1 actual LOP retains the existing `1/30` Fixed 30 Days deduction
- a full-month 28-day February employee with 2 actual LOP retains the existing `2/30` Fixed 30 Days deduction
- joining on the first day of the payroll period does not invoke the mid-month joining adjustment
- finalized payroll remains locked
- ESS employee can view only own payslips
- cross-tenant payroll access is rejected

## 9. SSOT Rule
This MVP SSOT is the implementation source of truth for the first production payroll slice. Any broader payroll capability that exceeds this contract must be defined in the continuation SSOT before implementation.

## 10. Implementation Notes
- build payroll around frozen monthly input summaries, not around live recalculation from raw operational records
- keep salary components configurable from day one
- keep proration method configuration at salary-component level; do not introduce a single tenant-wide divisor that overrides component settings in MVP
- use effective-dated salary assignments so historical payroll remains reproducible
- keep employee-band history as assignment-owned JSON snapshots rather than live band relations so later band-master edits cannot rewrite salary history
- apply the salary-assignment schema additions through the repository's current `prisma db push` deployment workflow; this feature does not introduce a migration directory
- treat India statutory support in MVP as architecture-ready but intentionally limited
- use the continuation document `05_SSOT_payroll-management-continuation.md` for features beyond MVP
- follow the UI placement contract in `4A. UI Surface Placement` so payroll setup does not get mixed with payroll operations or ESS
