# SSOT - employees Rejoin / Rehire Improvement
## Status: Implemented (owner-confirmed 10-Aug-2026; reconciled from Proposed)

**Module:** `employees` (continuation / improvement)
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_exit.md`, `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_exit-clearance-recovery.md`, `module/ssot/05_SSOT_exit-settlement-payroll.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_work-schedules.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_payroll-management-continuation.md`, `03B_CROSS_CUTTING.md`, `04_PRD.md`

## 1. Purpose
This document defines the approved long-term improvement path for handling employee rejoin / rehire without corrupting historical employee, exit, and operational records.

It extends the current employee and exit contracts into a future-safe model where:
- one human keeps one login identity in `users`
- one prior membership and employee cycle remain preserved as history
- every rejoin creates a new `membership`
- every rejoin creates a new `employee`
- every employee-side operational record after rejoin is tied to the new `employee_id`

It does not replace the current active `employees` SSOT during the first implementation phase.

## 2. Improvement Scope
Rejoin / rehire improvement may support:
- rejoining the same human without creating a duplicate `user`
- preserving prior memberships and employee rows as immutable history
- creating a fresh employee-side operational record set on every rejoin
- new employee code issuance on rejoin where business policy allows or requires it
- archived-record-aware uniqueness for membership, employee email, and employee code
- current-record resolution so active flows always use the latest employee row

## 3. Locked Improvement Rules
- Rejoin keeps the same `user` when the login identity is the same person.
- Rejoin creates a new `membership` for the tenant; the old membership becomes `archived`.
- Rejoin creates a new `employee`; the old employee row remains historical and must not be reused for active work.
- Every employee-related operational record after rejoin must be newly created against the new `employee_id`.
- Historical employee-cycle records must remain queryable and auditable.
- Active business flows must resolve only the current employee record and current membership record.
- Uniqueness must be enforced only among non-archived records where business continuity requires it.

## 4. Core Model

### 4.1 Identity, Access, and Employee Cycle Are Separate
The system must distinguish these concepts:

- `user` = human login identity
- `membership` = one tenant access lifecycle
- `employee` = one employee-side HR lifecycle record
- `rejoin chain` = continuity link between old and new employee records for the same person

Under this model:
- `employee_id` means one employment cycle
- `membership_id` means one tenant-access cycle
- rejoin means new cycle, not reuse of the old cycle

### 4.2 Current Flow Remains Valid For First Join
For a first-time employee:
- create `user` if required
- create `membership`
- create `employee`
- all operational records continue to use that `employee_id`

This is the same as the current system behavior.

### 4.3 Rejoin Flow
When a prior employee rejoins:
1. HR searches by email or other matching identifiers.
2. If an active employee / membership already exists for that same identity, duplicate creation is blocked.
3. If a prior employee exists but is not active, the UI prompts for rejoin confirmation.
4. On confirmation:
   - old `membership` becomes `archived`
   - new `membership` is created
   - old `employee` remains historical
   - new `employee` is created
   - a continuity link is created between the old and new employee rows
5. All new payroll, leave, attendance, asset, document, and exit activity runs on the new `employee_id`

### 4.4 Rejoin Is A New Employee Record, Not A Stint Inside The Same Row
This improvement does **not** treat rejoin as:
- reactivating the old employee row
- clearing old exit details
- continuing payroll/leave/assets on the old row

It treats rejoin as:
- same person identity
- new access cycle
- new employee cycle
- new operational records

## 5. Data Ownership

### 5.1 Current Active Contract
Today, the active codebase uses:
- `users`
- `memberships`
- `employees`
- `employee_exit_details`

and many downstream tables point directly to `employee_id`.

This remains the active contract until a later approved rollout promotes this improvement into implementation.

### 5.2 Long-Term Recommended Direction
Keep:
- `users` as durable human identity
- `memberships` as tenant access lifecycle
- `employees` as one employee-side employment lifecycle record

Add:
- a continuity-link table for rejoin chains

Recommended concept:
- `employee_rejoin_chains`

Minimum fields should include:
- `id`
- `tenant_id`
- `current_employee_id`
- `previous_employee_id`
- `created_at`
- `updated_at`

Optional future fields:
- `current_membership_id`
- `previous_membership_id`
- `confirmed_by_membership_id`
- `rejoin_reason`

### 5.3 Downstream Records Remain Employee-Scoped
The following records should continue to use `employee_id`, and this model remains valid because each rejoin creates a new employee row:
- attendance records
- leave requests and leave balances
- payroll assignments, inputs, runs, and payslips
- asset allocations and asset events
- employee documents
- exit details
- performance records
- work/task/project associations where the employee is the business subject

This is the main benefit of the chosen model.

## 6. Uniqueness And Archival Rules

### 6.1 Membership
There must be only one non-archived membership for the same `tenant + user`.

Allowed:
- archived old membership
- active new membership

Blocked:
- two active memberships for the same user in the same tenant

### 6.2 Employee Email
There must be only one non-archived employee record for the same `tenant + email`.

Allowed:
- archived old employee row with email `a@x.com`
- active new employee row with email `a@x.com`

Blocked:
- two active employee rows with the same email in the same tenant

### 6.3 Employee Code
There must be only one non-archived employee record for the same `tenant + employee_code`.

Business note:
- the stakeholder-approved direction is that employee code may change on rejoin
- code reuse is a separate business-policy decision and must still respect active-record uniqueness

### 6.4 Archive State Must Be Explicit
This model works only if `memberships` and `employees` have an explicit archival / inactive distinction.

Business-state examples:
- `active`
- `inactive`
- `resigned`
- `terminated`

Record-lifecycle examples:
- `archived`
- `archived_at`
- `is_archived`

The implementation may choose the exact shape, but current-vs-historical resolution must be deterministic.

## 7. Interface Contracts

Continuation behaviors may include:
- `findRejoinCandidate(input, ctx)`
- `confirmEmployeeRejoin(candidateId, input, ctx)`
- `archiveMembership(membershipId, input, ctx)`
- `createRejoinMembership(input, ctx)`
- `createRejoinEmployee(input, ctx)`
- `linkRejoinEmployeeRecords(input, ctx)`
- `resolveCurrentEmployeeRecord(input, ctx)`
- `resolveCurrentMembershipRecord(input, ctx)`

Possible continuation APIs:
- `POST /api/tenant/employees/rejoin/search`
- `POST /api/tenant/employees/[employeeId]/rejoin`
- `GET /api/tenant/employees/[employeeId]/rejoin-history`
- `GET /api/tenant/employees/current/by-email`

## 8. UI Surface Placement

### Employee list
May add:
- visibility of active vs archived employee cycles
- duplicate/rejoin detection during create
- `Rejoin Employee` action for eligible historical employees

### Add employee flow
May evolve from:
- only `Create Employee`

to:
- block if same email already has an active employee
- prompt `This looks like a previous employee. Is this a rejoin?`
- on confirmation, run rejoin flow instead of duplicate create

### Employee detail
Must eventually distinguish:
- current employee cycle
- previous employee cycles
- current operational tabs vs historical read-only history

Recommended long-term pattern:
- keep current tab structure
- make active operational actions use only the current employee row
- make old employee rows readable as historical records

### Membership / access UI
Archived memberships should:
- not appear in the normal membership navigation as active user-access rows
- remain available in history and relational queries

## 9. Business Rules
- a rejoin must not erase or overwrite prior exit history
- a rejoin must create a new employee row
- a rejoin must create a new membership row
- every employee-related operational record for the new cycle must be freshly created against the new `employee_id`
- old employee-cycle records must remain read-only unless an explicitly approved correction path exists
- active flows like assets, leave, attendance, payroll, and documents must resolve only the current employee record
- active access flows must resolve only the current membership record
- historical rows must remain available for audit, reporting, and relational lookup

## 10. Pros Of This Model
- Fits the current codebase because `employee_id` is already the operational anchor almost everywhere.
- Preserves old leave, payroll, asset, document, and exit history automatically.
- Avoids overwriting employee-cycle data on rejoin.
- Supports changed employee code on rejoin naturally.
- Requires less immediate downstream churn than introducing a new universal `employment_stint_id`.

## 11. Risks / Tradeoffs
- `employees` now clearly means one employee-cycle record, not one lifetime person profile.
- Duplicate detection and rejoin confirmation become critical.
- Active-record resolution must be centralized so business flows do not accidentally use old employee rows.
- Membership and employee uniqueness rules must be redesigned to be archive-aware.
- Historical reporting by person may require joins across old/new employee cycles.

## 12. Failure Cases
- reusing the previous employee row as the active rejoin row -> invalid design
- reactivating the previous membership instead of archiving it and creating a new one -> invalid workflow under this model
- creating a new employee row while leaving two active memberships for the same user in one tenant -> conflict
- creating a new employee row while another active employee row exists for the same email in one tenant -> conflict
- allowing active payroll, leave, attendance, asset, or document activity on an archived employee row -> integrity defect
- cross-tenant rejoin lookup leaking identity data -> forbidden / not found

## 13. Audit Requirements
Audit events required for future rollout:
- rejoin candidate matched
- rejoin confirmation accepted
- prior membership archived
- new membership created
- prior employee cycle linked as historical
- new employee cycle created
- rejoin blocked due to policy

## 14. Tests Required
- same `user` can create a new employee cycle through rejoin without creating a duplicate login identity
- archived membership plus new active membership works for the same user in the same tenant
- archived employee plus new active employee works for the same email in the same tenant
- previous exit details remain intact after rejoin
- new payroll, leave, asset, and document records are created against the new `employee_id`
- active flows always resolve the current employee record, not an archived one
- duplicate detection does not cross tenant boundaries

## 15. SSOT Rule
This continuation document is not the first-build contract. Rejoin / rehire improvements should be implemented only through additive, backward-compatible changes that preserve current system behavior until a later approved rollout promotes the following model into active delivery: same `user`, archived old `membership`, new `membership`, archived old `employee`, new `employee`, and fresh employee-scoped operational records for the rejoin cycle.

## 16. Implementation Notes
- do not break the current `employees` and `employee_exit_details` contract in the first rollout
- prefer additive archival-aware uniqueness and continuity-linking over destructive rewrites
- keep `users` as durable identity
- treat `memberships` and `employees` as cycle-based records under the long-term rejoin model
- introduce a central current-record resolver before enabling broad rejoin-driven writes
