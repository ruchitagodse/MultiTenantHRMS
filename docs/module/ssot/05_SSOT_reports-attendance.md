# SSOT - Attendance Reports
## Status: Implemented in Attendance module

**Owning module:** `attendance`
**Implementation:** `src/modules/attendance/attendance.service.ts`
**APIs:** `src/app/api/tenant/attendance/export`, `src/app/api/ess/team-attendance/export`

## Scope

Attendance owns tenant and manager attendance reporting because it owns attendance days, sessions, breaks, schedules, late marks, holiday snapshots, and attendance state calculation.

## Implemented Reports

- Tenant attendance workspace/report data for a date range.
- Tenant attendance export-ready JSON data.
- Manager direct-report attendance summary and export-ready JSON data.
- Monthly attendance report grid with daily cells and employee summaries.
- Attendance report finalization handoff to Payroll.

## Filters

Tenant attendance export supports:

- `fromDate` and `toDate`
- employee search
- department
- employee IDs
- attendance state

Manager export supports date range, search, and attendance state while restricting rows to real direct reports.

## Classification

The report uses the richer Attendance vocabulary rather than a single four-value report enum. Current states/codes include present/full-day, half-day, short-day, logged-in, on-leave, holiday, off-day, missed, not-marked, `WO`, `NH`, leave-type codes, late-mark and loss-of-pay combinations.

Monthly report cells also include login time, logout time, break time, total worked time, schedule information, late-mark information, and leave/payable-day summaries.

## Business Rules

- All rows are restricted to the authenticated tenant.
- Manager exports contain only direct reports.
- Business dates use the tenant timezone and employee work-schedule timezone resolution.
- Department holidays override tenant holidays through the Holidays resolver.
- Attendance remains the source of truth for presence, sessions, breaks, and late marks.
- Approved leave is combined with attendance for monthly display without changing attendance source records.
- On the tenant monthly attendance report, **Approve for payroll** evaluates absence across the complete report dataset, not only the rows currently visible after employee search or department filtering.
- When one or more employees have `summary.absent > 0`, the frontend must show an absence warning before the normal attendance-to-payroll handoff can continue. The warning shows the total absent days, the number of affected employees, and employee-level absence values.
- The warning must include a separate, visually prominent red payroll-impact container. It states the total absent days excluded from payable attendance and explains that those days pass to payroll as loss of pay (LOP), where they may reduce earnings according to the employee's salary-structure proration method.
- Absence is a warning, not a hard rejection. The user can continue only after typing the exact, case-sensitive acknowledgement `WARNING`; until it matches, the continuation action remains disabled.
- When there are no absent days, the existing standard approval confirmation is shown.
- This typed acknowledgement is a frontend safety control only. It does not add or imply a backend validation rule, does not change attendance records, and does not change the attendance-report finalization API contract.

## Current Boundary

This is not a file-download export service. The export endpoints return JSON report data; the UI can format or download that data. There is no separate `getAttendanceSummary` or `getDailyClassificationReport` function in the code.

The absence acknowledgement is intentionally not persisted as a separate payroll or audit entity. The subsequent handoff continues through the existing payroll API and workflow.
