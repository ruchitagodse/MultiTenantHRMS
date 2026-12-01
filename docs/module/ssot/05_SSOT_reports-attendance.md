# SSOT - Attendance Reports
## Status: Implemented in Attendance module (saved monthly report, sync, adjustments and change history aligned with code)

**Owning module:** `attendance`
**Implementation:** `src/modules/attendance/attendance.service.ts` (live calculation), `src/modules/attendance/attendance-report-store.service.ts` (saved report), `src/modules/attendance/attendance-report-store.logic.ts` (pure rules), `src/modules/attendance/attendance-report-flag.ts` (change marking)
**APIs:** `src/app/api/tenant/attendance/export`, `src/app/api/ess/team-attendance/export`, `src/app/api/tenant/attendance/report/*` (sync, finalize, adjustments, adjustments/preview, history, export)

## Scope

Attendance owns tenant and manager attendance reporting because it owns attendance days, sessions, breaks, schedules, late marks, holiday snapshots, and attendance state calculation.

## Implemented Reports

- Tenant attendance workspace/report data for a date range.
- Tenant attendance export-ready JSON data.
- Manager direct-report attendance summary and export-ready JSON data.
- Monthly attendance report grid with daily cells and employee summaries, served from a **saved monthly report** (see "Saved Monthly Report").
- Monthly attendance report CSV export (`GET /api/tenant/attendance/report/export`).
- Attendance report finalization handoff to Payroll.

## Filters

Tenant attendance export supports:

- `fromDate` and `toDate`
- employee search
- department
- employee IDs
- attendance state

Manager export supports date range, search, and attendance state while restricting rows to real direct reports.

The saved monthly report supports month, employee search (name, employee code, department name), department, and paging. Filtering, totals, and paging are worked out by the database so the browser receives one page of employees.

## Classification

The report uses the richer Attendance vocabulary rather than a single four-value report enum. Current states/codes include present/full-day, half-day, short-day, logged-in, on-leave, holiday, off-day, missed, not-marked, `WO`, `NH`, leave-type codes, late-mark and loss-of-pay combinations.

Monthly report cells also include login time, logout time, break time, total worked time, schedule information, late-mark information, and leave/payable-day summaries.

## Saved Monthly Report

The monthly report is saved so opening it does not recalculate the month. Raw attendance tables remain the source of truth; the saved tables hold the calculated result.

### Data ownership

- `attendance_report_periods`: one row per tenant and month. Holds `status` (`open` or `finalized`), `last_synced_at`, `last_synced_by_membership_id`, `changed_since_sync_at`, `changed_employee_ids`, `changed_all_employees`, `version`, and finalize/reopen actor and time fields.
- `attendance_report_days`: one row per employee per day. Holds the calculated result (`calculated_*`) and the result the report shows (`final_*`). `final_*` equals `calculated_*` unless an active adjustment applies (`is_adjusted`, `applied_adjustment_id`). Also holds worked/break/scheduled minutes, schedule and holiday flags, and the late-mark fields.
- `attendance_report_adjustments`: append-only record of admin adjustments. A revoked adjustment keeps its row. One active adjustment per employee and date.
- `attendance_report_day_history`: append-only; one row each time a saved day's final result changes, with old and new status, paid days, loss-of-pay days, the cause (`change_source`), the actor, the adjustment it belongs to (`adjustment_id`) and an optional note. A recalculation that changes nothing writes no row.
- `payroll_periods.has_stored_attendance_grid`: true when payroll kept its own copy of the attendance grid for a frozen month (older months). It is filled in on demand for older locked months that kept one.

### What the page shows (`meta.source`)

| Source | When | Label |
|---|---|---|
| Saved report (`saved`) | the month has a saved report and is not shown from payroll's own copy | "Report", with "Locked" when finalized, and "Last synced ..." |
| Payroll copy (`snapshot`) | the month is frozen for payroll and payroll kept its own grid | "Payroll copy - Locked" |
| Live (`live`) | the user forces a live view, or the saved tables are missing (see fallback) | "Live" with a pulsing red dot, meaning not saved |
| Not generated | no saved report for the month yet | "Generate report" |

- `meta.outOfDate` is true when the month has a saved report and `changed_since_sync_at` is set. The last-synced date is then shown in red, and the page offers a sync. Nothing syncs automatically: syncing is a manual action by the tenant admin.
- `meta.canAdjust` is true only when the month's saved report exists and is `open`.
- Fallback to the live calculation happens only when the database is missing the saved-report tables or columns (database error codes for a missing table or column). Any other failure is shown as an error, never hidden. The live view then carries a `fallbackReason`.

### Sync

- `POST /api/tenant/attendance/report/sync` with `month` (`YYYY-MM`), optional `includeToday`, optional `full`. Tenant admin only.
- A sync is refused while the month's payroll period is no longer open, and while the report is finalized ("Reopen it before syncing").
- By default a sync stops at yesterday. A day already saved keeps its result; a new day is saved blank until it is complete. `includeToday` also saves today.
- **Partial sync:** when the month was synced before, only some employees changed since, nothing that affects everyone changed, `includeToday` is not set and `full` is not set, only the changed employees are recalculated. Employees left out keep their saved days untouched.
- **Full sync:** used for the first sync, when `changed_all_employees` is set, when `includeToday` is set, when `full: true` is sent, and always when payroll freezes attendance.
- Each recalculated day is compared with its saved day. Only days whose result differs are written; identical days are counted as unchanged. New days are created and days that no longer exist are removed.
- A change to a day's final result is recorded in day history with source `sync`. A day getting its first real result after being blank is not a change. A day that only moved between "Present" and the late-mark penalty because late marks were renumbered is recorded with the note "This employee's late marks were renumbered, so the penalty moved."
- A sync writes an audit event (`report_sync`) with counts: employees, whether it was partial, days, created, updated, unchanged, removed, history entries.

### Concurrency and lock

- The slow calculation is done **without** the month lock. The lock (a per tenant and month database advisory lock) is taken only for the write.
- `attendance_report_periods.version` goes up by one on every write made under the month lock and on every change marking. A sync remembers the version it started from; if the version moved before its write, that calculation is discarded and the sync recalculates once more. If it loses the race twice it fails with "The attendance report was changed while it was being synced. Try again in a moment."
- Writes are batched: new days in chunks of 300, updates in chunks of 300 (a single statement per chunk), history in chunks of 500, deletes in chunks of 1,000.
- After a sync, `changed_since_sync_at`, `changed_employee_ids` and `changed_all_employees` are cleared only when no change was recorded after the sync began. A change that arrives during a sync stays flagged.
- Adjustments, adjustment removal, per-employee refresh, sync, payroll lock and reopen all take the same month lock.

### Marking changes

Changes that affect the saved report are recorded on the month's row by `markAttendanceReportChanged`: it sets `changed_since_sync_at`, bumps `version`, and either appends the employee to `changed_employee_ids` (a change to one employee) or sets `changed_all_employees` (a change that affects everyone). The employee list may hold repeats; the sync removes them before using it.

| Change | Effect on the saved report |
|---|---|
| Tenant-admin attendance session or break created, corrected, or cancelled | That employee's month is recalculated immediately. If that cannot be done, the employee is marked changed. |
| Approved attendance correction request | Same as above. |
| Leave approved (including auto-approved on submit) or cancelled | That employee is recalculated immediately for every month the leave covers, starting from the leave's real start date in its first month. If that cannot be done, the employee is marked changed. |
| Holiday created, updated (old and new month), or deleted | The month is marked changed for everyone. |
| Work schedule or work schedule assignment created, updated, archived, restored, ended, or set as default | Every saved month of the tenant is marked changed for everyone. Narrowing this to the affected office, department or employee is not implemented; everyone is recalculated. |
| Report reopened from a payroll lock | The month is marked changed for everyone. |

- When the month is locked (finalized) or payroll is past open, a change is not applied; the month is only marked changed so the page can say so.
- A failure to mark or refresh never fails the action that caused it.
- A partial sync does not pick up a new joiner; a full sync does.

### Adjustments

- Tenant admin only. `POST /api/tenant/attendance/report/adjustments` (employee, date, type, reason of 3 to 500 characters) and `DELETE` of the same route (adjustment id, optional reason up to 500 characters). `POST .../adjustments/preview` shows what an adjustment would change without saving.
- Types: `full_day` (count a half day as a full day), `full_day_late_mark` (count a half day as a full day and as a late mark), `waive_late_mark` (waive the late mark of the day).
- Which types apply to a day depends on the day: a half day can be counted as a full day; a day counting as a late mark can have it waived. Leave days, absences, weekly offs, holidays, days with an active session, future days, and on-time full days have none.
- Adjusting a day replaces any active adjustment on that day (the old one is revoked with "Replaced by a new adjustment"). The employee's month is recalculated so later late marks and penalties are renumbered; every changed day is written to history (`adjustment`, `adjustment_revoked`, `adjustment_cascade`).
- Raw login, logout and break records are never edited by an adjustment.
- Adjustments are refused when the report is finalized or the payroll period is no longer open.
- Audit events: `report_adjustment_create`, `report_adjustment_revoke`.

### Day history

- `GET /api/tenant/attendance/report/history?employeeId=&date=` returns the day's calculated and shown status, the available adjustments, all adjustments (active and removed), and the history entries, each with its `adjustment_id` when it belongs to one.
- Change sources: `sync`, `adjustment`, `adjustment_revoked`, `adjustment_cascade`, `attendance_change`, `attendance_change_cascade`, `leave_change`.
- A directly changed login, logout, or break is recorded with a note such as "Attendance corrected: login X to Y". A late-mark penalty that moves between days is recorded with a note saying so.
- The history drawer groups each adjustment with the changes it caused (oldest first) and lists other changes separately. Wording avoids short codes and avoids showing "Present changed to Present".

### Locking for payroll

- **Approve for payroll** on the report page calls `POST /api/tenant/attendance/report/finalize`, which creates the payroll period if needed and prepares payroll's attendance summaries for the month (`finalizePayrollAttendanceForMonth`). Preparing them first brings the saved report up to date with a full sync. It does not lock the report. It is refused if the payroll month is no longer open ("Attendance is already finalized for this payroll month").
- **Finalize attendance** (freeze) on the payroll page brings the saved report up to date with a full sync, locks it (`status = finalized`), re-checks that nothing changed during the sync (unlocking and retrying up to three times, then failing with "Attendance kept changing while it was being frozen. Try again in a moment."), and stores payroll's totals from it. It is also refused while any attendance session is still open (missing checkout), listing the affected employees and dates.
- The month must be over (tenant today after the last day of the month) before payroll reads it.
- If the freeze fails for any reason, the report is reopened so it does not stay locked.
- Reopening a report (failed freeze, restore checkpoint, deleting the payroll period) takes the month lock, sets `status = open`, sets `reopened_at`, and marks the month changed for everyone. Restore checkpoint and delete period write their own payroll audit events; the reopen itself writes none.
- A locked report is read as it stands. If it was marked changed after being locked, payroll refuses to continue ("Attendance changed after it was frozen for payroll. Restore the payroll checkpoint to include the changes.").

### Loss-of-pay email to managers

- Tenant admins send one email per reporting manager (manual send from `/api/tenant/attendance/lop-report`), and a daily job (`/api/internal/attendance/monthly-lop-report`, 01:00) sends the previous month's emails on days 1 to 3 of each month in the tenant timezone. Delivery rules and the planned tenant scheduling are in [LOP Report Delivery](05_SSOT_lop-report.md).
- The email reads the saved report for the month, adjustments included, so it matches the report page and payroll. A month frozen with payroll's older stored copy, and a month never saved, use the live calculation instead.
- Sending the email never syncs the report. It uses the report as last synced, even when the report page shows it as out of date.
- When the data comes from the saved report and it has a last sync time, the email shows one line under the employee table: "Attendance data as of 3 Nov 2026, 01:00 AM (IST)". The time is the report's last sync time (not the time the email is sent), shown in the tenant default timezone with the zone named. The line is added with the table, so it appears even in templates a tenant has edited.
- When there is no sync time (live calculation, payroll's older stored copy, or a report never synced), no line is shown.
- The delivery record does not store the sync time.

### Scheduled report sync

- One shared daily cron (`/api/internal/attendance/report-sync`, protected by the scheduler secret) brings the saved report up to date for every active tenant. It runs at 00:00 UTC (05:30 to 06:29 IST), after local midnight so yesterday is included, and always before the LOP report cron (02:00 UTC, 07:30 to 08:29 IST) so the LOP email reads a current report. Both finish before 09:00 IST. On the Hobby plan a cron starts anywhere inside its UTC hour, so keep at least one full hour between them; when the LOP schedule time changes, move this one with it.
- It covers the previous month and the current month in each tenant's timezone, up to yesterday. Today is still in progress and is never saved by this job.
- A month is synced only when it is behind: never synced, flagged as changed since the last sync, or last synced before the day it had to reach (today for the current month; the 1st of the next month for a past month, which means every day of it was finished).
- Finalized months and months already approved for payroll are skipped, not treated as failures.
- It runs the same sync as the manual button, recorded as "system" (no person): saved days and history entries have no membership, and the audit event actor is `system`.
- Tenants are processed one after another, least recently synced first, and the job stops starting new syncs after 45 seconds (the route limit is 60). Tenants left over are logged and picked up first on the next run.
- The scheduled sync has no tenant settings and no on/off switch: it always runs for every active tenant.
- Decided (latest result only): each month's saved report record keeps the latest sync result in `sync_result_at`, `sync_result_status` (`synced`, `up_to_date`, `skipped`, `failed`), `sync_result_message` and `sync_result_source` (`scheduled` or `manual`). The nightly job records every month it looks at, including skipped and failed ones. A successful manual sync also records `synced` / `manual`, in the same update that sets the last-synced time, so an older failure is not left on screen. A failed manual sync is not recorded (the admin sees the error); this also stops a mistaken click from overwriting the nightly result. The next result replaces the previous one; there is no history table. A full per-night history can be added later if needed.
- The Attendance settings screen (Attendance Report Sync tab) shows these results read-only for the three most recent months, through `GET /api/tenant/attendance/report/sync-status` (tenant admin only).
- The LOP schedule reads the report's freshness through `getSavedReportFreshnessForMonth`: current when synced after the month ended with no unsynced changes; `never_synced` or `out_of_date` holds the LOP email back (see the LOP report SSOT).

## Business Rules

- All rows are restricted to the authenticated tenant.
- Manager exports contain only direct reports.
- Business dates use the tenant timezone and employee work-schedule timezone resolution.
- Department holidays override tenant holidays through the Holidays resolver.
- Attendance remains the source of truth for presence, sessions, breaks, and late marks.
- Approved leave is combined with attendance for monthly display without changing attendance source records.
- The saved report is derived data. It can always be rebuilt from raw attendance, leave, holidays, schedules, and active adjustments.
- On the tenant monthly attendance report, **Approve for payroll** evaluates absence across the complete report dataset, not only the rows currently visible after employee search or department filtering. Absence totals come from saved days where loss of pay exceeds unpaid leave, so nothing is counted twice.
- When one or more employees have `summary.absent > 0`, the frontend must show an absence warning before the normal attendance-to-payroll handoff can continue. The warning shows the total absent days, the number of affected employees, and employee-level absence values.
- The warning must include a separate, visually prominent red payroll-impact container. It states the total absent days excluded from payable attendance and explains that those days pass to payroll as loss of pay (LOP), where they may reduce earnings according to the employee's salary-structure proration method.
- Absence is a warning, not a hard rejection. The user can continue only after typing the exact, case-sensitive acknowledgement `WARNING`; until it matches, the continuation action remains disabled.
- When there are no absent days, the existing standard approval confirmation is shown.
- This typed acknowledgement is a frontend safety control only. It does not add or imply a backend validation rule, does not change attendance records, and does not change the attendance-report finalization API contract.

## Current Boundary

This is not a file-download export service. The export endpoints return JSON report data (and CSV for the monthly report); the UI can format or download that data. There is no separate `getAttendanceSummary` or `getDailyClassificationReport` function in the code.

The absence acknowledgement is intentionally not persisted as a separate payroll or audit entity. The subsequent handoff continues through the existing payroll API and workflow.

Known limits of the saved report:

- A work schedule or assignment change recalculates everyone; it is not narrowed to the affected office, department or employee.
- A partial sync does not add a new joiner; run a full sync (`full: true`) or wait for payroll's full sync.
- A daily scheduled sync exists (see "Scheduled report sync"); a month the job has not reached yet still shows as out of date and can be synced by hand.
- Behaviour when two syncs of the same month overlap (one retry, then a "try again" message) is implemented but has no automated test.
- The saved-report calculation has not been load-tested at thousands of employees.
