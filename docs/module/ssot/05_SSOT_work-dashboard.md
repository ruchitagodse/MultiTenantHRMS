# SSOT - work-dashboard Module
## Status: Implemented (owner-confirmed 10-Aug-2026; reconciled from Proposed)

**Module:** `work-dashboard`
**Primary UI:** `/app`
**Depends On:** `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_helpdesk.md`, `module/ssot/05_SSOT_announcements.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_departments.md`

## 1. Purpose

This module defines the tenant-admin `Work` dashboard.

It owns:
- the operational home view for tenant HR/admin users
- cross-module summary visibility for people operations
- prioritized action visibility for pending HR work
- drill-down entry points into the owning operational modules
- a shared definition of what the `/app` landing page must answer every day

It does not own:
- employee master data
- attendance source records
- leave request source records
- payroll source records
- helpdesk ticket source records
- announcement authoring or publication logic
- department, membership, or policy source records

## 2. Product intent

The `Work` dashboard must answer:

- what needs attention today
- what is blocked or overdue
- whether people operations are healthy enough to proceed
- which module the admin should open next

The dashboard must not behave as a tenant-onboarding status page once onboarding is complete.

The current generic tenant-readiness overview is transitional and must be replaced by this module contract.

## 3. v1 Scope

The v1 `Work` dashboard supports:

- a `Today at work` summary band
- an `Action required` section ordered by operational urgency
- a `People operations snapshot` section for employee/admin readiness
- an `Attendance and leave health` section for current-period visibility
- a `Payroll readiness` section for month-stage awareness
- a `Communication and support` section for announcements, notifications, and helpdesk visibility
- an `Upcoming events` section for birthdays, anniversaries, holidays, and important dates
- `Quick actions` that route to the owning module surfaces

Future-ready but deferred:

- user-configurable widgets
- saved dashboard layouts by role
- advanced trends and chart-heavy analytics
- scheduled digest delivery
- cross-module predictive alerts

## 4. Information architecture

The canonical section model for v1 is:

1. `Today at work`
2. `Action required`
3. `People operations snapshot`
4. `Attendance and leave health`
5. `Payroll readiness`
6. `Communication and support`
7. `Upcoming events`
8. `Quick actions`

These sections define the dashboard contract. Visual layout may evolve, but the meaning of these sections must not drift without updating this SSOT.

## 5. Section contract

### 5.1 Today at work

This section surfaces the most important same-day counts.

Representative metrics may include:

- total active employees
- present today
- absent today
- on leave today
- pending attendance corrections
- pending leave approvals
- open helpdesk tickets
- upcoming birthdays or anniversaries

This section is summary-only and must drill into the owning modules for detail work.

### 5.2 Action required

This section is the dashboard priority queue.

It must favor actionable items over passive reporting and may include:

- leave approvals pending review
- attendance corrections pending review
- missing or incomplete attendance states
- payroll blockers for the current month
- unresolved helpdesk issues
- employees or records missing required setup for downstream workflows

Ordering rules:

- overdue items first
- due-today items second
- high-impact blockers third
- informational items last

### 5.3 People operations snapshot

This section gives readiness visibility across core people records.

It may summarize:

- employee master count and recent additions
- users/access coverage
- department readiness
- HR policy/document availability
- employees with incomplete required records

This section exists to show operational readiness, not onboarding completion.

### 5.4 Attendance and leave health

This section summarizes the current attendance and leave operating state.

It may include:

- attendance rate for the active period
- late mark counts
- correction request volume
- employees with missing logs
- leave requests by state
- leave utilization or current leave load
- shortcut entry into the monthly attendance report

### 5.5 Payroll readiness

This section keeps payroll stage visibility on the home screen without turning the dashboard into the payroll workspace.

It may include:

- current payroll period
- attendance freeze/readiness state
- employees missing payroll setup
- runs waiting for review or finalization
- month not ready due to unresolved prerequisites

### 5.6 Communication and support

This section summarizes workforce-facing communication and support activity.

It may include:

- recent announcements
- unread notifications
- open helpdesk tickets
- high-priority unresolved support items

### 5.7 Upcoming events

This section gives near-term operational awareness.

It may include:

- birthdays
- work anniversaries
- holidays
- scheduled announcements
- important payroll or attendance dates

### 5.8 Quick actions

This section must expose the most common admin shortcuts.

The preferred v1 action set is:

- `Add employee`
- `Review leave`
- `Open attendance`
- `Open payroll`
- `Post announcement`
- `Open helpdesk`

Equivalent labels are allowed if they preserve the same intent.

## 6. Navigation and module boundaries

The dashboard belongs to the `Work` rail and reflects these related operational modules:

- Dashboard
- Employees
- Celebrations
- User Access
- HR Policies
- Attendance
- Attendance Corrections
- Attendance Report
- Leave
- Payroll
- Announcement
- Helpdesk
- Scrum Governance

Boundary rules:

- the `Work` dashboard must stay focused on HR/admin operations
- `Workspaces` project delivery content does not belong on the primary `Work` dashboard unless it creates an HR-side operational exception
- `System` setup content does not belong on the primary dashboard except as readiness indicators or blockers
- the dashboard must link outward to owning modules instead of duplicating full workflows inside `/app`

## 7. Data ownership

This module is an orchestration and read-model surface. It does not create a new source-of-truth table in v1.

Primary references may include:

- employee records from `employees`
- department readiness from `departments`
- membership/access readiness from `memberships-users`
- policy/document visibility from `hr-documents`
- attendance summaries, corrections, and reports from `attendance`
- leave requests and leave state from `leave`
- payroll period/run readiness from `payroll-management`
- ticket summaries from `helpdesk`
- announcement visibility from `announcements`

Derived projections may include:

- `today_work_summary`
- `action_required_summary`
- `people_operations_summary`
- `attendance_leave_health_summary`
- `payroll_readiness_summary`
- `communication_support_summary`
- `upcoming_events_summary`

## 8. Interface contracts

Required behaviors:

- `getWorkDashboard(ctx)`
- `getTodayAtWorkSummary(filters, ctx)`
- `listActionRequiredItems(filters, ctx)`
- `getPeopleOperationsSnapshot(filters, ctx)`
- `getAttendanceLeaveHealth(filters, ctx)`
- `getPayrollReadiness(filters, ctx)`
- `getCommunicationSupportSummary(filters, ctx)`
- `listUpcomingEvents(filters, ctx)`
- `listQuickActions(ctx)`

Representative HTTP surface:

- `GET /api/tenant/work-dashboard`

Tenant admin / HR UI surface:

- `/app`

The HTTP contract may be delivered by one aggregated endpoint in v1 even if the internal implementation composes several source services.

## 9. Business rules

- all dashboard data must be tenant-scoped
- dashboard values must derive from underlying module source records and must not be manually overridden
- the dashboard is an orchestration surface, not a second workflow surface
- every metric or alert shown on the dashboard must have a drill-down path to its owning module
- the dashboard must prefer actionability over vanity metrics
- onboarding status may remain visible as context, but it must not dominate the home screen after onboarding completion
- if a module has no usable data yet, the dashboard should show a clear empty-state or readiness cue rather than hide the section entirely
- the dashboard must remain useful on first-day setup tenants and mature tenants, but with different emphasis

## 10. Empty-state and maturity behavior

For newly activated or lightly configured tenants:

- show readiness cues for departments, employees, access, and policies
- show the next recommended setup step
- do not present misleading operational health metrics when source data does not yet exist

For operating tenants with active HR data:

- prioritize action queues, current-period summaries, and blockers
- demote setup messaging to contextual support only

## 11. Failure cases

- cross-tenant dashboard access -> not found
- dashboard metrics showing stale or contradictory source data -> data integrity defect
- action-required items without a valid drill-down destination -> contract defect
- non-HR/non-admin user opening the tenant admin dashboard -> forbidden
- mature tenants still seeing onboarding-first content as the dominant home experience -> product contract defect

## 12. Audit requirements

Audit events required for:

- none for passive dashboard reads in v1

Operational note:

- source modules continue to own audit events for their own writes
- dashboard interactions that only navigate or reveal summaries do not create duplicate audit records in v1

## 13. Tests required

- tenant-scoped dashboard summary only reflects tenant-owned records
- action-required ordering places overdue and blocking items first
- empty-state tenants show setup guidance without false operational metrics
- mature tenants show action-oriented operational content instead of onboarding-dominant content
- every dashboard card or queue item links to a valid owning module route
- attendance, leave, payroll, and helpdesk summaries match source module data
- unauthorized users cannot access dashboard data

## 14. SSOT rule

`/app` must remain the tenant-admin `Work` dashboard: a tenant-scoped operational home that summarizes people operations, surfaces priority actions, and routes users into the owning HR modules without becoming a duplicate source of truth or reverting to a generic onboarding overview.
