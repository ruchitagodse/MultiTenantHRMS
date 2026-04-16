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
- Task 3: Reuse office timezone and location data inside attendance and holiday modules.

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
- Task 1: Connect schedule templates to attendance logic after the module is live.
- Task 2: Implement layered schedule assignment in this order: employee -> department -> office -> tenant default.
- Task 3: Support richer clock-based rules such as breaks, overnight shifts, and overtime configuration.
- Task 4: Finalize break handling design for clock-based schedules before employee-side attendance marking starts.
- Task 5: Require and validate a tenant default schedule before employee-side attendance marking begins.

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
- Task 2: Add manager-selection support once reporting-line scope is finalized.
- Task 3: Revisit employee import so it can validate against department, office, and job-title settings catalogs.
