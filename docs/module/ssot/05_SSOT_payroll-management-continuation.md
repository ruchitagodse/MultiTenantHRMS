# SSOT - payroll-management Continuation
## Status: Proposed

**Module:** `payroll-management`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_job-titles.md`, `module/ssot/05_SSOT_ess-portal.md`, `04_PRD.md`

## 1. Purpose
This document defines the approved expansion path for payroll after the MVP is stable.

It extends MVP into:
- Indian statutory compliance
- tax declaration and proof workflows
- bank transfer outputs
- reimbursement and variable-pay maturity
- final settlement
- compliance reports and employee payroll self-service maturity

It does not replace the MVP SSOT during the first implementation phase.

## 2. Continuation Scope
Post-MVP payroll may support:
- PF employee/employer computation
- ESI applicability and computation
- professional tax by state
- TDS annualization and monthly deduction planning
- old vs new tax regime support
- employee investment declaration
- proof submission and verification
- previous employer income capture
- reimbursement workflows
- bonus / incentive / shift allowance workflows
- bank file generation
- Form 16 and related outputs
- final settlement
- labour welfare fund and other state-specific expansions where approved

## 3. Additional Data Ownership

Additional continuation tables may include:
- `tax_regimes`
- `tax_slabs`
- `employee_tax_declarations`
- `investment_proofs`
- `previous_employer_income`
- `pf_rules`
- `pf_contributions`
- `esi_rules`
- `esi_contributions`
- `professional_tax_rules`
- `professional_tax_calculations`
- `tds_calculations`
- `reimbursements`
- `bank_transfer_batches`
- `bank_transfer_entries`
- `compliance_exports`
- `final_settlements`
- `final_settlement_components`

## 4. Additional Interface Contracts

Continuation behaviors may include:
- `projectAnnualTax(employeeId, financialYear, ctx)`
- `saveEmployeeTaxDeclaration(input, ctx)`
- `submitInvestmentProof(input, ctx)`
- `calculatePfForPayrollRun(runId, ctx)`
- `calculateEsiForPayrollRun(runId, ctx)`
- `calculateProfessionalTaxForPayrollRun(runId, ctx)`
- `calculateTdsForPayrollRun(runId, ctx)`
- `generateBankTransferBatch(periodId, ctx)`
- `generateForm16(financialYear, employeeId, ctx)`
- `createFinalSettlement(input, ctx)`

Possible continuation APIs:
- `/api/tenant/payroll/tax/*`
- `/api/tenant/payroll/statutory/*`
- `/api/tenant/payroll/bank/*`
- `/api/tenant/payroll/final-settlement/*`
- `/api/ess/profile/tax/*`
- `/api/ess/profile/form16`

## 4A. UI Surface Placement

This section extends the MVP navigation placement and keeps advanced payroll features organized by responsibility.

### Settings surfaces
Settings should continue to own reusable payroll configuration and statutory rule setup.

Continuation settings should own:
- statutory configuration
- PF rule setup
- ESI rule setup
- professional tax rule setup
- tax-regime and financial-year rule setup
- reimbursement category/configuration if centrally defined

### Work / operational navigation surfaces
Work navigation should continue to own execution-heavy payroll operations.

Continuation work surfaces should own:
- payroll dashboard and payroll period operations from MVP
- tax projection review at operational level if managed centrally
- compliance export runs
- bank transfer batch generation
- final settlement processing workspace
- reimbursement approval/processing workspace if not split into another module

Recommended route direction in continuation:
- `/app/payroll`
- `/app/payroll/compliance`
- `/app/payroll/bank`
- `/app/payroll/final-settlement`

### Employee detail admin surfaces
Employee detail pages should own employee-specific payroll administration and history.

Continuation employee-detail surfaces should own:
- extensions to the MVP employee salary revision history only when separately approved; the base revision lineage, drawer, and accordion history already belong to the MVP employee payroll tab
- employee tax setup summary if admin-managed
- employee reimbursement/payroll input view if scoped per employee
- employee final-settlement summary/details

### ESS surfaces
ESS should own employee-facing payroll self-service workflows.

Continuation ESS surfaces should own:
- payslip list/download
- Form 16 download
- tax declaration
- investment proof submission
- salary history visibility if approved
- reimbursement claim/status visibility if product includes it in ESS

Recommended route direction in continuation:
- `/ess/profile`
- optional dedicated `/ess/payroll`
- optional dedicated `/ess/tax`

## 5. Continuation Business Rules
- statutory rules must be configurable and effective-dated
- financial-year versioning is mandatory for tax and statutory rule sets
- PT must support state-wise slab configuration
- ESI thresholds must not be hardcoded permanently
- TDS must support old and new regime selection
- employee declaration and proof workflows must remain auditable
- final settlement must be based on employee lifecycle state such as resignation and LWD
- asset recovery or loan recovery may influence final settlement through downstream integration, but those modules remain the source of truth for their own states

## 6. Continuation Failure Cases
- statutory rule missing for target financial year -> validation error / blocked calculation
- employee proof submitted after declared cutoff -> policy-driven rejection or warning
- final settlement generated without resignation/LWD readiness -> conflict
- bank transfer export attempted for non-finalized payroll -> conflict

## 7. Continuation Audit Requirements
Audit events required for:
- tax declaration submitted
- proof submitted or verified
- statutory export generated
- bank batch generated
- final settlement calculated
- final settlement approved

## 8. Continuation Tests Required
- PF, ESI, PT, and TDS calculation rules resolve by effective date and financial year
- employee tax regime selection affects projection correctly
- professional tax slab selection works by state
- bank transfer export includes finalized employees only
- final settlement computes earnings and recoveries correctly
- ESS employee can access only own tax/payslip documents

## 9. SSOT Rule
This continuation document is not the first-build contract. Features listed here should be implemented only after MVP capability from `05_SSOT_payroll-management-mvp.md` is stable or when a later approved scope explicitly promotes them into active delivery.

## 10. Implementation Notes
- keep the MVP payroll core stable before expanding compliance breadth
- prefer rule tables over hardcoded statutory logic
- use financial-year and effective-date scoping for all tax/statutory configs
- reimbursement, declaration, and settlement flows may become separate submodules later if scale demands it
- keep advanced payroll UI aligned with `4A. UI Surface Placement` so settings, operations, employee admin, and ESS remain clearly separated
