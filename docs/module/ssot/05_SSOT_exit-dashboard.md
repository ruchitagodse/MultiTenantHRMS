# SSOT - exit-dashboard Module
## Status: In Progress

**Module:** `exit-dashboard`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_payroll-management-continuation.md`, `module/ssot/05_SSOT_notifications.md`

## 1. Purpose
This module defines the operational dashboard for employee exits.

It owns:
- tenant-scoped exit summary visibility
- pending-action visibility across exit functions
- overdue and priority alert visibility
- quick drill-down entry points into case, clearance, settlement, and document work

It does not own:
- the canonical exit case record
- asset issue or recovery records
- payroll calculation or final-settlement computation
- binary document storage or document-version history

## 2. v1 Scope
The exit dashboard supports:
- top-level counts for active and completed exits
- status distribution for open exit work
- upcoming, due-today, and overdue last working day visibility
- pending clearance, pending settlement, and pending document visibility
- spotlighting escalated cases such as absconding or disputed recovery
- quick links to the highest-priority exit cases

Future-ready but deferred:
- configurable dashboard widgets
- trend charts beyond simple monthly/department summaries
- saved dashboard views per role
- scheduled dashboard digests

## 3. Data Ownership
This module is an orchestration and read-model surface. It does not create a new source-of-truth table in v1.

Primary references:
- `employees`
- `employee_exit_details`
- asset-recovery states from `asset-management`
- settlement states from `payroll-management`
- exit-document references from `document-management` / `hr-documents`

Derived dashboard projections may include:
- `active_exit_count`
- `exit_status_summary`
- `upcoming_lwd_count`
- `overdue_clearance_count`
- `pending_settlement_count`
- `pending_documents_count`
- `escalated_exit_count`

## 4. Interface Contracts

Required behaviors:
- `getExitDashboardSummary(filters, ctx)`
- `getExitDashboardStatusSplit(filters, ctx)`
- `listUpcomingExitDates(filters, ctx)`
- `listOverdueExitActions(filters, ctx)`
- `listEscalatedExitCases(filters, ctx)`

Required dashboard filters:
- date range
- department
- office
- exit reason
- case owner
- status

Representative HTTP surfaces:
- `GET /api/tenant/exit/dashboard`
- `GET /api/tenant/exit/dashboard/alerts`

Tenant admin / HR UI surfaces:
- `/app/exit`

## 5. Business Rules
- dashboard data must be tenant-scoped
- dashboard counts must derive from source records and must not be manually overridden
- dashboard status summaries must reflect the underlying exit-case and employee-exit state without redefining source statuses
- overdue indicators must be date-driven and deterministic
- escalated-case visibility must include at minimum absconding and unresolved clearance blockers
- the dashboard is a navigation and monitoring layer; all detailed updates must route to the owning operational surface

## 6. Failure Cases
- cross-tenant dashboard access -> not found
- dashboard count generated from stale or partial source joins -> data integrity defect
- showing closed/completed cases as overdue -> calculation defect
- user without permitted HR/admin access opening the dashboard -> forbidden

## 7. Audit Requirements
Audit events required for:
- none for passive dashboard reads in v1

Operational note:
- underlying source modules still audit their own state changes; the dashboard should not duplicate those audit events

## 8. Tests Required
- dashboard summary counts match underlying exit source records
- status split reflects current source statuses accurately
- upcoming, today, and overdue LWD buckets classify dates correctly
- escalated cases surface correctly when absconding or blockers are present
- filters constrain the dashboard to tenant-scoped matching records only
- unauthorized users cannot access dashboard data

## 9. SSOT Rule
Exit dashboard code must remain a tenant-scoped monitoring surface that derives all counts, alerts, and priority views from underlying exit, recovery, settlement, and document source records without introducing a conflicting source of truth.
