# SSOT - exit-cases Module
## Status: In Progress

**Module:** `exit-cases`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_offices.md`

## 1. Purpose
This module defines the primary case-management surface for employee exits.

It owns:
- the operational list of exit cases
- case initiation and case-owner assignment
- key exit metadata such as reason, dates, and status progression
- the timeline and note trail needed to manage an exit through completion

It does not own:
- employee master-record truth
- detailed asset recovery truth
- final settlement computation truth

## 2. v1 Scope
Exit cases support:
- a tenant-scoped master list of all exit cases
- creation of a new exit case
- viewing and editing case metadata
- assigning or reassigning case owner
- recording resignation date when applicable
- recording notice-period context where applicable
- proposing and confirming last working day
- tracking case status until completion
- case-level notes and internal follow-up history

Future-ready but deferred:
- multi-step approval chains for exit initiation
- bulk exit-case creation
- configurable SLA timers by exit reason
- separate legal-review or grievance subflow

## 3. Data Ownership
Primary references:
- `employee_exit_details` for employee-side exit detail fields
- `employees`

Where a unified exit-case abstraction is introduced, minimum fields should include:
- `id`
- `tenant_id`
- `employee_id`
- `exit_reason_id` or normalized reason value
- `resignation_date` (nullable)
- `notice_period_days` (nullable)
- `proposed_last_working_day` (nullable)
- `confirmed_last_working_day` (nullable)
- `case_owner_membership_id`
- `status`
- `remarks`
- `created_at`
- `updated_at`

Recommended statuses:
- `Initiated`
- `In Progress`
- `Pending Clearance`
- `Pending Settlement`
- `Pending Documents`
- `Completed`
- optional `Cancelled` only if reversal policy is approved

## 4. Interface Contracts

Required behaviors:
- `listExitCases(filters, ctx)`
- `getExitCaseById(exitCaseId, ctx)`
- `initiateExitCase(input, ctx)`
- `updateExitCase(exitCaseId, input, ctx)`
- `assignExitCaseOwner(exitCaseId, ownerId, ctx)`
- `confirmExitCaseLwd(exitCaseId, input, ctx)`
- `addExitCaseNote(exitCaseId, input, ctx)`

Required case-list filters:
- search
- department
- office
- case owner
- exit reason
- status
- last working day range

Representative HTTP surfaces:
- `GET /api/tenant/exit/cases`
- `POST /api/tenant/exit/cases`
- `GET /api/tenant/exit/cases/[exitCaseId]`
- `PATCH /api/tenant/exit/cases/[exitCaseId]`
- `POST /api/tenant/exit/cases/[exitCaseId]/notes`

Tenant admin / HR UI surfaces:
- `/app/exit/cases`

Accepted interaction design:
- `/app/exit/cases` is the primary case-management workspace.
- The selected case’s details, retention decision, clearance, settlement, and documents open in side drawers from this workspace.
- Separate full-page stage workspaces are not required for the current approved product design.

## 5. Business Rules
- Work handover is available from each Exit Case and its case-detail tabs through `GET/POST /api/tenant/exit/cases/[exitCaseId]/handover`.
- Handover lists open owned projects, active direct reportees, unfinished tasks assigned to the leaving employee, reviews waiting for that employee, and unfinished reportee tasks for visibility only.
- The handover screen is a read-only responsibility checklist. Project links open `/app/workspaces/projects/[id]`, reportee links open `/app/employees/[id]?tab=employment`, and task/review links open `/app/work-management?tab=tasks` in new tabs. Changes are made through those modules, with no replacement selectors or transfer-confirmation action in the handover screen. The checklist displays pending task and review counts and reloads live readiness when HR returns or clicks Refresh. The urgent admin exception remains available.
- Live source records determine readiness. Outstanding responsibilities block Exit completion unless a same-tenant administrator records an urgent exception with a mandatory reason. Exceptions cover only the recorded responsibilities; newly assigned responsibilities remain blockers.
- Handover transfer and exception history is append-only in the existing audit-event store. The source project, employee, task, and review records remain authoritative; no duplicate handover task ledger is maintained.
- An urgent exception preserves unresolved responsibilities for follow-up, including after exit completion. Completed urgent cases permit remaining transfers; cancelled cases do not. Retention cancellation after confirmed transfers requires a controlled reversal rather than silently undoing handover.
- every exit case must be tenant-scoped
- one continuous employee exit event should map to one primary exit case
- case initiation must capture an exit reason and employee reference
- confirmed last working day must be historically preserved once set, with audit on later changes
- case-owner assignment must reference an active tenant member with permitted HR/admin authority
- status progression must not bypass mandatory downstream obligations such as clearance, settlement, or required documents
- the applicable document set is selected by normalized exit reason; all applicable documents are required by default, with only individually approved tenant-policy exceptions allowed
- case notes are internal operational records and must not replace formal audit events
- retention is required only for resignation; termination and absconding treat it as not applicable
- exit-interview appointment, completion, and summary are applicable only to resignation

## 6. Failure Cases
- cross-tenant exit-case access -> not found
- initiating a duplicate primary exit case for the same continuous exit event -> conflict
- assigning an unauthorized or inactive case owner -> validation error / forbidden
- setting completion before required downstream readiness -> conflict
- updating a completed case without an allowed reopening path -> conflict

## 7. Audit Requirements
Audit events required for:
- exit case created
- exit reason updated
- case owner assigned or changed
- last working day confirmed or changed
- exit case completed
- exit case cancelled or reopened if those flows are approved

## 8. Tests Required
- exit case can be created for a valid tenant employee
- tenant scoping prevents cross-tenant case access
- case list supports search and filter combinations correctly
- duplicate primary-case creation is rejected
- case-owner assignment is permission-gated
- status cannot advance to completed when downstream blockers remain
- notes attach to the correct case without cross-case leakage

## 9. SSOT Rule
Exit case code must keep one tenant-scoped operational record per continuous exit event, preserve authoritative reason and date history, and coordinate downstream completion gates without replacing the source-of-truth rules owned by employees and downstream operational modules.
