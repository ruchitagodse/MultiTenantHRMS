# SSOT - exit Module
## Status: Implemented

**Module:** `exit`  
**Project:** UJustGrow  
**Requirement:** `FR-016` exit lifecycle management

## 1. Purpose
The Exit family orchestrates employee separation from initiation through clearance, settlement, documents, and completion. It is tenant-scoped and uses the Exit Case as the operational record; employee, asset, payroll, and document modules retain ownership of their underlying facts.

## 2. Lifecycle
`Initiate case -> SOP / confirm LWD -> Clearance -> Settlement -> Documents -> Complete exit`

Exit types are `resignation`, `termination`, and `absconding`.

- Retention is available only for resignation. A retained employee cancels the exit case.
- Termination and absconding use `not_applicable` retention and continue directly with the exit workflow.
- Exit interview is applicable only to resignation. It must not appear or block completion for termination or absconding.
- Settlement is applicable to all three exit types, with type-specific adjustments where required.
- Completion requires confirmed LWD, completed clearance, HRMS/attendance deprovisioning, approved or paid settlement, and all documents currently marked Required by tenant policy.

## 3. Cross-module ownership
- `exit-cases`: case, reason, LWD, SOP, notes, and completion gate.
- `exit-clearance-recovery`: asset recovery, department no-dues, access deprovision, evidence, and notes.
- `exit-settlement-payroll`: settlement preparation, adjustments, approval, and payment.
- `exit-documents`: exit-specific document matrix, upload/link/issue lifecycle, and policy-based readiness.
- `tenant-settings`: document Required/Optional policy.

## 4. Non-negotiable rules
- Every read and mutation is tenant-scoped and auditable.
- A completion status never bypasses mandatory downstream obligations.
- Asset deallocation is a separate explicit action; an asset becomes available only after deallocation succeeds.
- UI presentation may use drawers and cards, but does not alter lifecycle or source-of-truth rules.

## 5. Test expectations
- each exit type follows its applicable SOP and completion gates;
- termination and absconding never require an exit interview;
- policy-required documents block completion while optional documents do not;
- a completed exit has completed clearance, valid settlement state, and inactive HRMS access.
