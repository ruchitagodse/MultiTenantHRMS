# SSOT - hire-contracts Module (M13–M15)
## Status: Active

**Module:** `hire-contracts`
**Project:** UJustGrow
**Source PRD:** `HRMS Hire Model — Product Requirements v4.0` (§5 Contract & Workforce Lifecycle M13–M15; §1.5–1.6 commercial/conversion logic)
**Depends On:** `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_hire-masters.md`, `module/ssot/05_SSOT_hire-recruitment.md`, `module/ssot/05_SSOT_hire-onboarding.md`, `module/ssot/05_SSOT_hire-finance.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_notifications.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
This module owns the post-placement workforce lifecycle for hire-managed deployments and conversions, plus offboarding for all hire-owned exits.

It owns:
- the Placement record (the joining event; placement type = commercial model)
- M13 Contract Management — lifecycle of every agency-payroll deployment (Models B and C)
- M14 Conversion — executing the conversion clause when a client absorbs a contractor (Model C)
- M15 Offboarding — exit for any reason, with reason-driven downstream behavior

It does not own:
- fee calculation / invoicing (see `05_SSOT_hire-finance.md`) — this module raises fee events and reads conversion fee outcomes; finance computes and invoices
- the candidate/offer pipeline (see `05_SSOT_hire-recruitment.md`)
- the canonical employee record (`employees`) — this module re-categorizes the person on conversion and marks exit, but `employees` owns the record

## 2. Locked v1 Rules
- A Placement is created from an accepted offer's joining; `placement_type` = commercial model.
- A Contract exists only for Models B and C (agency payroll); commission placements have no contract.
- The conversion window is configurable per contract (Contract Term or Fixed Days), never a hardcoded number.
- Within-window conversion owes a fee (finance event + auto-invoice, contract closes, conversion recorded); after-window conversion owes no fee (record + stop billing); no conversion runs the term or extends it.
- Extensions create a new term version (history kept); billing continues; the conversion window recalculates only if the clause says so.
- Offboarding asset return applies to AGENCY-provided assets only; client-provided assets are the client's recovery responsibility.
- The account owner is alerted 30 days before the conversion window closes (revenue protection).
- Soft-delete only; contract amendments and conversions are append-only history.

## 3. Data Ownership

Primary tables:
- `hire_placements`
- `hire_contracts`
- `hire_contract_terms` (term versions for extensions)
- `hire_conversion_events`
- `hire_offboardings`

### 3.1 Placement (`hire_placements`)
The joining event; one per accepted offer that results in a join.

Minimum fields: `id`, `tenant_id`, `candidate_requisition_id`, `offer_id`, `onboarding_case_id`, `employee_id`, `client_id`, `placement_type` (commercial model), `payroll_relationship`, `placement_date` (= joining date), `replacement_guarantee_start_date`, `replacement_guarantee_days`, `recruiter_partner_commission_split`, `status`, `created_at`, `updated_at`.

### 3.2 M13 Contract Management (`hire_contracts`, `hire_contract_terms`)
Lifecycle of every agency-payroll deployment (Models B and C). Created from placement: term, start/end dates, client billing rate, candidate cost, conversion clause (from req, confirmable at signing). Active contract drives the monthly billing cycle (finance M16/M17). LWD recorded on any exit; may differ from contract end (early exit → pro-rata final invoice).

Minimum `hire_contracts` fields: `id`, `tenant_id`, `placement_id`, `employee_id`, `client_id`, `current_term_id`, `client_billing_rate_monthly_inr`, `candidate_cost_monthly_inr`, `overhead_percent`, `conversion_eligible`, `window_basis` (`contract_term`/`fixed_days`), `window_days`, `fee_basis` (`flat`/`percent_annual_ctc`), `fee_value`, `billing_cycle_day`, `last_working_day`, `status`, `created_at`, `updated_at`.

Minimum `hire_contract_terms` fields: `id`, `tenant_id`, `contract_id`, `version`, `start_date`, `end_date`, `client_billing_rate_monthly_inr`, `candidate_cost_monthly_inr`, `is_current`, `created_at`.

`hire_contracts` statuses: `Active` → `Extended` → `On Hold` → `Conversion In Progress` → `Completed`; plus `Terminated`.

### 3.3 M14 Conversion (`hire_conversion_events`)
Executes the conversion clause when a client absorbs a contractor. Initiation allowed only on contracts with `conversion_eligible = Y`. The system computes conversion notification date vs window end (window = contract term or fixed days, per clause). Within window → fee event (flat or % of annual CTC per clause) → invoice raised (M17) → on payment + transition date, contract closes and the person is re-categorized (client payroll or internal, as applicable). Outside window → conversion recorded, billing stops at transition date, NO fee event; history preserved for client-relationship analytics. A Conversion Confirmation Letter is generated.

Minimum fields: `id`, `tenant_id`, `contract_id`, `notified_date`, `window_end_date`, `within_window` (boolean, computed), `fee_event_id` (nullable; only within window), `fee_basis`, `fee_value_computed_inr`, `transition_date`, `new_payroll_relationship` (`client_payroll`/`internal`), `conversion_letter_ref`, `status`, `created_at`, `updated_at`.

`hire_conversion_events` statuses: `Notified` → `Fee Assessed (Within/Outside Window)` → `Invoice Raised (if within)` → `Transitioned` → `Closed`.

### 3.4 M15 Offboarding (`hire_offboardings`)
Triggered by contract end, resignation, termination, conversion, client decision, or absconding (each from the Offboarding Reason master with its own downstream behavior). Flow: LWD confirmation → asset return checklist (AGENCY-provided assets only) → access de-provisioning (bound to M11 items) → final settlement / final invoice (pro-rata for contracts) → exit interview where applicable. Absconding path: no-contact protocol, asset recovery escalation, database flag (visible on future duplicate-check hits).

Minimum fields: `id`, `tenant_id`, `placement_id`, `contract_id` (nullable), `employee_id`, `offboarding_reason_id`, `last_working_day`, `asset_return_checklist_ref`, `access_deprovision_complete`, `final_invoice_id` (nullable), `final_settlement_status`, `exit_interview_done`, `absconding_flag_set`, `status`, `created_at`, `updated_at`.

`hire_offboardings` statuses: `Initiated` → `In Progress` → `Pending Clearance` → `Completed`.

### 3.5 Required Indexes And Uniqueness
- unique `hire_placements(tenant_id, offer_id)`
- unique `hire_contracts(tenant_id, placement_id)`
- unique `hire_contract_terms(tenant_id, contract_id, version)`
- unique `hire_conversion_events(tenant_id, contract_id)` (one active conversion per contract; history via status)
- unique `hire_offboardings(tenant_id, placement_id)`
- index `hire_contracts(tenant_id, status, billing_cycle_day)` (billing run)
- index `hire_contracts(tenant_id, conversion_eligible, window_end_date)` (window-expiry alerts)

## 4. Interface Contracts

Required behaviors:
- `createPlacement(offerId, input, ctx)` (from joining; sets type = commercial model)
- M13: `createContract(placementId, input, ctx)`, `extendContract(contractId, input, ctx)` (new term version), `holdContract(contractId, input, ctx)`, `recordContractLwd(contractId, input, ctx)`, `terminateContract(contractId, input, ctx)`, `getContract(contractId, ctx)`, `listContracts(filters, ctx)`
- M13 alerts: `computeConversionWindowRemaining(contractId, ctx)`, `runConversionWindowAlerts(ctx)` (D-30 revenue-protection), `runContractEndAlerts(ctx)` (D-45/D-15)
- M14: `initiateConversion(contractId, input, ctx)` (eligible-only), `assessConversionFee(conversionId, ctx)` (within/outside window), `recordConversionTransition(conversionId, input, ctx)` (close contract, re-categorize person), `generateConversionLetter(conversionId, ctx)`
- M15: `initiateOffboarding(placementId, input, ctx)`, `confirmLwd(offboardingId, input, ctx)`, `generateAssetReturnChecklist(offboardingId, ctx)` (agency-provided only), `deprovisionAccess(offboardingId, ctx)`, `recordFinalSettlement(offboardingId, input, ctx)`, `recordExitInterview(offboardingId, input, ctx)`, `setAbscondingFlag(offboardingId, ctx)`, `completeOffboarding(offboardingId, ctx)`

HTTP surfaces (representative):
- `POST /api/v1/hire/placements`
- `POST /api/v1/hire/placements/[placementId]/contract`, `PATCH /api/v1/hire/contracts/[contractId]`, `.../extend`, `.../hold`, `.../lwd`, `.../terminate`
- `POST /api/v1/hire/contracts/[contractId]/conversion`, `POST /api/v1/hire/conversions/[conversionId]/assess`, `.../transition`, `.../letter`
- `POST /api/v1/hire/placements/[placementId]/offboarding`, `PATCH /api/v1/hire/offboardings/[offboardingId]` (lwd, assets, deprovision, settlement, exit-interview, complete)

UI surfaces (ESS-primary; see `05_SSOT_hire.md` §4A):
- `/ess/hire` operations (`account_manager`, `hr_manager`; conversion initiation = `account_manager`): `/ess/hire/contracts`, `/ess/hire/contracts/[contractId]` (terms, conversion, offboarding tabs); `/ess/hire/offboarding`, `/ess/hire/offboarding/[offboardingId]`; contract book / conversion-window dashboards under `/ess/hire/reports`
- `/app/hire` governance: tenant-wide contract/conversion oversight, access correction, archival

## 5. Business Rules
- Placement is created once per joined offer; `placement_type` equals the commercial model and is immutable after creation.
- Contracts exist only for `contract_margin` and `contract_plus_conversion`; commission placements never create a contract.
- An active contract drives the monthly billing cycle in finance; pausing (`On Hold`) suspends billing per finance rules.
- Extensions create a new `hire_contract_terms` version; the prior term is retained; billing continues; the conversion window recalculates only if the clause specifies.
- Conversion may be initiated only when `conversion_eligible = Y`.
- The system computes `within_window` from the notification date vs window end (window = contract term or fixed days per clause).
- Within window → a Conversion Fee event is created (flat or % of annual CTC) → invoice raised (M17); on payment + transition date the contract closes and the person is re-categorized; outside window → conversion recorded, billing stops at the transition date, NO fee event, history preserved.
- A Conversion Confirmation Letter is generated for every executed conversion.
- LWD may differ from contract end; early exit triggers a pro-rata final invoice (finance).
- Offboarding reason drives downstream behavior (e.g. conversion vs termination vs absconding); absconding sets a database flag visible on future duplicate-check hits and escalates asset recovery.
- Asset return covers agency-provided assets only; client-provided assets are recorded as the client's recovery responsibility; de-provision is bound to the M11 allocation items.
- Replacement-guarantee breach (placed candidate exits within the guarantee period) raises the replacement-guarantee outcome in finance (free replacement requisition or credit note).
- Window-expiry alert notifies the account owner 30 days before the conversion window closes.
- All amendments, conversions, and exits are audited (who, when, before/after).

## 6. Failure Cases
- cross-tenant placement/contract/conversion/offboarding access → not found
- creating a contract for a commission placement → validation error
- initiating conversion on a contract with `conversion_eligible = N` → conflict
- assessing/raising a conversion fee when computed `within_window = false` → must produce no fee event (guard), not an error, but raising one is a conflict
- extending a terminated/completed contract → conflict
- offboarding asset-return checklist including client-provided assets for recovery → validation error
- completing offboarding before clearance (assets/access/settlement) → conflict
- duplicate placement/contract/offboarding for the same parent → conflict
- conversion/contract action by an unauthorized functional role → forbidden

## 7. Audit Requirements
Audit events required for:
- placement created
- contract created / extended (new term) / held / terminated; LWD recorded
- conversion initiated / fee assessed (within/outside window) / transitioned / closed
- conversion letter generated
- offboarding initiated / LWD confirmed / assets returned / access de-provisioned / final settlement recorded / exit interview recorded / completed
- absconding flag set
- conversion-window and contract-end alerts dispatched

## 8. Tests Required
- placement is created once per joined offer with the correct commercial model
- contracts are created only for Models B and C, never for commission placements
- extension creates a new term version, retains history, and continues billing
- conversion window recalculates on extension only when the clause says so
- conversion initiation is rejected when `conversion_eligible = N`
- within-window conversion creates a fee event and raises an invoice; outside-window creates none and stops billing at transition
- conversion transition closes the contract and re-categorizes the person (client/internal payroll)
- conversion confirmation letter is generated
- early exit produces a pro-rata final invoice
- offboarding asset return covers agency-provided assets only; client-provided are record-only
- absconding sets a duplicate-check-visible flag and escalates asset recovery
- replacement-guarantee breach raises the finance replacement outcome
- D-30 window-expiry alert and D-45/D-15 contract-end alerts dispatch correctly
- completing offboarding is blocked until clearance is satisfied
- cross-tenant access returns not found
- unauthorized functional-role contract/conversion action is forbidden

## 9. SSOT Rule
Contract code must keep the conversion window configurable per contract, compute within/after-window outcomes deterministically (fee + auto-invoice within window; record + stop-billing after window), keep agency vs client asset recovery responsibility unambiguous via `provided_by`, and preserve every amendment/conversion/exit as immutable history with revenue-protection alerts.
