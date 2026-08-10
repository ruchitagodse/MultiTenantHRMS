# Improvements

Use this file to track follow-up implementation work that should be remembered after the current slice is shipped.

## `05_SSOT_tenant-settings.md`
Pending tasks
- Task 1: Split PAN and GST validation into stronger India-specific format rules when compliance scope is finalized.
- Task 2: Revisit `Mark onboarding complete` wording and final behavior after Offices, Job Titles, and Work Schedules are fully integrated into tenant setup.
- Task 3: Add a stronger searchable help pattern across settings screens if the workspace search becomes interactive later.

## `05_SSOT_offices.md`
Pending tasks
- Task 1: Add address and region metadata to offices.
- Task 2: Connect office assignment into employee create/edit flows.
- Task 3: Reuse office timezone and location data inside attendance and holiday modules beyond direct schedule assignment.

## `05_SSOT_departments.md`
Pending tasks
- Task 1: Add parent-child hierarchy and org-chart compatibility without breaking the current settings list flow.
- Task 2: Decide whether department timezone should participate in later attendance-timezone fallback or remain descriptive only.

## `05_SSOT_job-titles.md`
Pending tasks
- Task 1: Connect employee designation selection to the job-title catalog instead of free-text-only input.
- Task 2: Consider grade/band metadata once compensation and org-structure scope are expanded.

## `05_SSOT_work-schedules.md`
Pending tasks
- Task 1: Support richer clock-based rules such as breaks, overnight shifts, and overtime configuration.
- Task 2: Expand occurrence rules beyond Saturday if more weekday-specific monthly patterns are approved.
- Task 3: Add manager-facing shift-change UI after employee, department, office, and tenant assignment flows are stable.
- Task 4: Add clearer assignment-history views once attendance starts consuming effective-dated schedule changes.

## `05_SSOT_holidays.md`
Pending tasks
- Task 1: Add holiday calendar views and year-based navigation once attendance planning is locked.
- Task 2: Reuse office metadata if holidays later expand from department scope to location-aware scope.
- Task 3: Connect holiday resolution directly into attendance and leave business-date evaluation when those modules begin.

## `05_SSOT_notification-preferences.md`
Pending tasks
- Task 1: Implement settings-facing notification preference toggles.
- Task 2: Reconcile tenant-level vs user-level ownership once more notification categories are introduced.

## `05_SSOT_subscription-billing.md`
Pending tasks
- Task 1: Finalize the first provider-facing contract for plan visibility and billing history.
- Task 2: Add upgrade and checkout UI once billing provider assumptions are approved.

## `05_SSOT_employees.md`
Pending tasks
- Task 1: Migrate employee office and job-title storage from names to explicit foreign-key references when the next schema pass is approved.
- Task 2: Evolve direct-manager support into fuller reporting-line and dotted-line hierarchy when org-structure scope expands.
- Task 3: Revisit employee import so it can validate against department, office, and job-title settings catalogs.

## `05_SSOT_ess-portal.md`
Pending tasks
- Task 1: Add a workspace switcher for future mixed-role tenant users if admin and employee access must coexist in one account.
- Task 2: Replace ESS attendance and leave placeholders with real module implementations.
- Task 3: Expand manager dashboard cards into real team attendance and approval metrics once those modules are live.

## `05_SSOT_attendance.md`
Pending tasks
- Task 1: Add admin correction and audit-reviewed attendance adjustment flows without weakening employee self-marking ownership.
- Task 2: Decide whether holidays and off-days should remain informational or become rule-driven restrictions for attendance marking in later slices.
- Task 3: Expand manager team attendance from summary-only visibility into review workflows once attendance policy and approvals are finalized.
