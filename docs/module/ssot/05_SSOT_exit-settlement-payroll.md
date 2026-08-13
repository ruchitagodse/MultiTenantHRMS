# SSOT - exit-settlement-payroll Module
## Status: In Progress

**Module:** `exit-settlement-payroll`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_payroll-management-continuation.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_asset-management.md`

## 1. Purpose
This module defines the exit-time settlement and payroll closure workspace.

It owns:
- settlement readiness visibility
- tracking of earnings, recoveries, and net payable state for exit closure
- settlement approval and payout status tracking
- payroll-exit coordination status

It does not own:
- salary structure definition
- attendance and leave source calculations
- statutory payroll rule ownership
- original asset or loan source balances

## 2. v1 Scope
Settlement and payroll support:
- confirmed payroll last working day visibility
- draft final-settlement preparation
- earnings and deductions summary for exit closure
- pending recovery integration from clearance and other source modules
- settlement approval status
- settlement paid status and payment reference capture
- operational visibility of whether the company owes the employee or the employee owes the company

Future-ready but deferred:
- full statutory final-settlement maturity for every jurisdictional rule
- automated bank transfer batch generation from the exit workspace
- configurable settlement component formulas at the exit surface
- employee-facing settlement acceptance workflow

## 3. Data Ownership
Primary references:
- payroll outputs and settlement entities from `payroll-management`
- exit LWD state from exit-case and employee-exit source records
- attendance and leave summaries from their source modules
- recovery values from `asset-management` and other approved recovery-owning modules

If a dedicated settlement tracking entity is introduced, minimum fields should include:
- `id`
- `tenant_id`
- `exit_case_id`
- `confirmed_last_working_day`
- `gross_earnings_amount`
- `gross_recovery_amount`
- `net_settlement_amount`
- `settlement_status`
- `payment_status`
- `payment_date` (nullable)
- `payment_reference` (nullable)
- `created_at`
- `updated_at`

Recommended settlement statuses:
- `Not Started`
- `Draft`
- `Under Review`
- `Approved`
- `Paid`

## 4. Interface Contracts

Required behaviors:
- `getExitSettlement(exitCaseId, ctx)`
- `prepareExitFinalSettlement(exitCaseId, ctx)`
- `recordExitSettlementAdjustments(exitCaseId, input, ctx)`
- `approveExitFinalSettlement(exitCaseId, input, ctx)`
- `markExitSettlementPaid(exitCaseId, input, ctx)`
- `syncExitPayrollStatus(exitCaseId, ctx)`

Representative HTTP surfaces:
- `GET /api/tenant/exit/cases/[exitCaseId]/settlement`
- `POST /api/tenant/exit/cases/[exitCaseId]/settlement/prepare`
- `PATCH /api/tenant/exit/cases/[exitCaseId]/settlement`
- `POST /api/tenant/exit/cases/[exitCaseId]/settlement/approve`
- `POST /api/tenant/exit/cases/[exitCaseId]/settlement/pay`

Tenant admin / HR UI surfaces:
- `/app/exit/settlement`
- `/app/exit/settlement/[exitCaseId]`

## 5. Business Rules
- settlement data must be tenant-scoped
- final settlement must not be prepared without a confirmed last working day
- settlement calculations must read recovery and deduction inputs from owning modules wherever available, rather than silently duplicating balances
- settlement approval status must remain distinct from payment completion status
- settlement applies to resignation, termination, and absconding; type-specific adjustments may be recorded without mutating source payroll, asset, or attendance data
- unresolved mandatory recoveries may block settlement approval per policy
- settlement must preserve whether the outcome is employee-payable, company-payable, or zero balance
- updating settlement figures after approval must require a controlled edit / reopen path with audit

## 6. Failure Cases
- cross-tenant settlement access -> not found
- preparing final settlement without confirmed LWD -> conflict
- marking settlement paid before approval -> conflict
- using stale or missing source recovery values -> validation error / blocked workflow
- unauthorized finance / HR action on settlement approval or payment -> forbidden

## 7. Audit Requirements
Audit events required for:
- final settlement prepared
- manual settlement adjustment recorded
- final settlement approved
- final settlement reopened if allowed
- settlement marked paid

## 8. Tests Required
- settlement cannot be prepared without confirmed LWD
- source leave, attendance, and recovery values flow into settlement correctly
- approval status and payment status remain separate
- settlement payment capture persists date and payment reference correctly
- unauthorized users cannot approve or pay settlements
- post-approval edits require the approved reopen path
- tenant scoping prevents cross-tenant settlement access

## 9. SSOT Rule
Exit settlement and payroll code must treat confirmed LWD as the gating lifecycle fact, derive recoveries and deductions from their owning systems, preserve a clear separation between approval and payout, and never present an exit settlement as closed when required financial obligations remain unresolved.
