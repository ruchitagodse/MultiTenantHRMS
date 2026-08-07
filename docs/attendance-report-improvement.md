# Attendance Report Improvement Analysis

## Status

Analysis only. No application changes are included in this document.

## Purpose

This document records the current monthly attendance-report query behaviour, the daily attendance calculation flow, the source-of-truth (SSOT) constraints, and the recommended optimization path.

**Report route:** `/app/attendance/report?month=2026-06`  
**Observed report request:** 903 ms total (`186 ms` Next.js and `718 ms` application code)

## Executive Summary

The monthly attendance report already bulk-loads attendance days, sessions, breaks, leave, and holidays. It does **not** run one database query for every employee-day.

The main performance issue is work-schedule resolution. During the observed report request for approximately 16 employees, schedule assignments and schedule definitions were loaded repeatedly for individual employees. This produced 127 schedule/office-related SQL queries out of 144 substantive SQL queries.

The recommended change is to bulk-load the offices, overlapping work-schedule assignments, default schedule, and unique referenced schedule definitions once per report request. Employee/day resolution should then continue in memory, preserving the current effective-dated assignment rules.

## Evidence from Captured Query Log

The following figures are from the supplied Prisma log for June 2026.

| Measure | Observed count |
| --- | ---: |
| Prisma query log entries before report response | 152 |
| Connection checks (`SELECT 1`) | 8 |
| Substantive SQL queries | 144 |
| Work-schedule assignment reads | 16 |
| Work-schedule reads | 27 |
| Work-schedule day reads | 27 |
| Work-schedule occurrence reads | 27 |
| Work-schedule break reads | 27 |
| Office reads | 3 |
| Schedule/office queries in total | 127 |

The 16 `work_schedule_assignments` reads show one assignment lookup per employee. The 27 schedule-definition reads occur because Prisma separately loads the default schedule and assignment-linked schedule relations, including days, occurrences, and breaks.

The query log therefore confirms the N+1 issue. The earlier fixed claim of a 13-query report is not supported by the captured data and should not be used as a benchmark.

## Current Employee-Day Calculation Flow

For a selected month, the report evaluates every employee/date cell in memory.

For 16 employees in a 30-day month, that is approximately 480 cells. These cells do not cause 480 database queries.

### Bulk-loaded data

The report first loads:

- active employees;
- attendance days for all selected employees and dates;
- sessions for the returned attendance days;
- breaks for the returned sessions;
- approved leave overlapping the month; and
- tenant and department holidays overlapping the month.

The results are placed in maps keyed by employee and business date. The report then checks those maps for every employee/date combination.

### Schedule-dependent calculation

For each employee/date, the report resolves the effective work schedule using this priority:

1. Employee assignment
2. Department assignment
3. Office assignment
4. Tenant default schedule

The schedule provides the working/off-day status, timezone, scheduled start time, full-day threshold, half-day threshold, late-mark policy, and configured break allowance.

### Daily result order

When attendance exists, credited time is calculated as:

`credited minutes = worked minutes + min(recorded break minutes, configured break allowance)`

The attendance result is then:

| Condition | Daily result | Matrix display |
| --- | --- | --- |
| Credited time meets full-day threshold | Full day | `P` |
| Credited time meets half-day but not full-day threshold | Half day | `HD` |
| Credited time is above zero but below half-day threshold | Short day | `HD` |
| Session remains open | Logged in | Live/active state |

When no attendance session exists, the status order is:

1. Approved leave
2. Holiday
3. Schedule off-day
4. Past working day: missed/absent (`A`)
5. Today or future working day: attendance not marked

Attendance takes priority when someone works on a holiday, so a worked holiday can display as a full day or half day.

## Recommended Optimization

### 1. Bulk-load schedule context once per report request

Before resolving any employee/date cells, load the following data once for the selected tenant and month:

- offices used by report employees;
- all schedule assignments whose effective range overlaps the selected month;
- the active tenant default schedule; and
- complete definitions for all unique referenced schedules, including days, occurrences, and breaks.

Index the results in memory by assignee type and assignee ID. Reuse the existing resolution priority and date-overlap rules when selecting the employee's schedule for each date.

### 2. Load each schedule definition once

Employees may share a tenant, department, office, or employee schedule. A schedule definition should be fetched once per unique schedule ID, not once for every employee assigned to it.

### 3. Keep current bulk attendance-data loading

Attendance days, sessions, breaks, leave, and holidays are already loaded in batches and should remain batch-loaded. The in-memory employee/date loop is appropriate and should not be replaced with per-day database lookups.

### 4. Reduce employee query payload

The employee query currently retrieves a broad employee record. Restrict the selected fields to those required by the report, for example employee ID, employee code, display name, join date, department, office, and displayed contact fields.

### 5. Preserve archived schedules for historical reads

The current monthly schedule query filters assignment-linked schedules to `status: 'active'`. This creates a historical integrity defect: a valid old assignment becomes invisible after its schedule is archived.

For report/history resolution, load the schedule referenced by an assignment regardless of current active status. For create/update assignment flows, continue to allow only active schedules.

## Expected Query Impact

The exact physical SQL count depends on Prisma's relation-loading behaviour, but the schedule work should become effectively constant per report request.

| Area | Observed baseline | Optimization target |
| --- | ---: | ---: |
| Schedule/office SQL queries | 127 | Approximately 6-10 |
| Substantive report SQL queries | 144 | Approximately 25-35 |
| Employee/day calculations | ~480 in memory | ~480 in memory |

The target does not mean the report has only 6-10 total database queries. It means the schedule-resolution portion no longer grows with employee headcount.

## SSOT Alignment Requirements

The implementation must retain these rules from the attendance and work-schedules SSOTs:

- Resolve schedules by the target date, not the employee's current assignment.
- Preserve resolution order: employee, department, office, then tenant default.
- Respect effective-from and effective-to boundaries.
- Keep archived schedules unavailable for new assignments.
- Allow historical report resolution to use the archived schedule linked to a valid historical assignment.
- Keep attendance days, sessions, breaks, leave, holidays, late marks, and payroll summaries as their current owning modules define them.
- Do not let live attendance changes silently alter finalized payroll results.

## CSV Export Finding

The monthly CSV headers are ordered as:

1. Workday count - WFH
2. Workday count - WFO
3. Working days

The exported row values are currently written as Working days, WFH, then WFO. The values should be reordered to match the headers.

The CSV second row has the same number of columns as the headers, so it does not contain extra empty columns.

## Frozen-Month Daily Details

The current interface hides the live attendance matrix once payroll has advanced beyond the open state and shows the frozen attendance summary instead.

If a read-only daily detail view is added for a frozen month, its data contract must be explicit:

- show an immutable daily snapshot that corresponds to the frozen payroll summary; or
- clearly label any live attendance records as non-payroll data.

Displaying mutable live daily calculations as though they were the payroll-frozen record would conflict with the payroll SSOT.

## Search Debouncing

The current employee search filters the client-side table immediately on every keystroke. A 250 ms debounce is a valid optional user-interface improvement for large employee lists. It is independent of the database-query optimization.

## Verification Plan

Use the same tenant, report month, and active employee set before and after the change.

1. Enable Prisma query logging in development or staging only.
2. Record total and schedule-related SQL query counts.
3. Record page duration and application-code duration.
4. Compare every report output field for employees using employee, department, office, and tenant-default schedules.
5. Include effective-dated changes and archived historical schedules in the test data.
6. Confirm that daily codes, attendance totals, leave codes, late marks, and payroll-facing totals remain unchanged except for the approved archived-schedule correction.

Success means schedule query count remains roughly constant as employee count grows, while report results stay correct.

## Relevant Implementation and SSOT Files

- `src/modules/attendance/attendance.service.ts`
- `src/components/tenant/tenant-attendance-report-workspace.tsx`
- `src/modules/work-schedules/work-schedule-assignment.service.ts`
- `docs/module/ssot/05_SSOT_attendance.md`
- `docs/module/ssot/05_SSOT_reports-attendance.md`
- `docs/module/ssot/05_SSOT_work-schedules.md`
- `docs/module/ssot/05_SSOT_payroll-management-mvp.md`
