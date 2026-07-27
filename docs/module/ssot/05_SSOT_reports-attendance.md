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

## Current Boundary

This is not a file-download export service. The export endpoints return JSON report data; the UI can format or download that data. There is no separate `getAttendanceSummary` or `getDailyClassificationReport` function in the code.
