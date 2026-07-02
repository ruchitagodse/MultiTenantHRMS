# SSOT - reports Module
## Status: Draft

**Module:** `reports`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_holidays.md`, `04_PRD.md`

## 1. Purpose
This module provides tenant-scoped operational reporting for attendance and leave in v1.

It owns:
- attendance summary reports
- leave-aware daily classification reports
- export-ready report data APIs in initial form

It does not own:
- raw attendance data entry
- leave approval workflow
- holiday configuration source of truth

## 2. Locked v1 Rules
- reports are tenant-scoped only
- report business dates use tenant default timezone
- daily classification must support:
  - `present`
  - `leave`
  - `holiday`
  - `not_marked`
- holiday classification uses precedence `department -> tenant -> none`

## 3. Data Inputs
This module reads from:
- employees
- attendance days/sessions
- leave requests
- holidays
- tenant settings for timezone context

## 4. Interface Contracts

Required behaviors:
- `getAttendanceSummary(input, ctx)`
- `getDailyClassificationReport(input, ctx)`
- `exportAttendanceReport(input, ctx)`
- `exportLeaveReport(input, ctx)`

Minimum report filters:
- date or date range
- department filter where applicable
- employee filter where applicable

## 5. Business Rules
- only tenant admins access tenant-level reports in v1 unless employee-specific personal reporting is separately exposed elsewhere
- report calculations use tenant business dates, not client/device local dates
- attendance presence is determined from attendance module source records
- leave classification uses approved/pending/declined workflow semantics as defined by leave module
- holiday classification uses holidays module precedence rules
- no report may include data from another tenant

## 6. Failure Cases
- cross-tenant report access -> not found/forbidden
- invalid date range -> validation error
- unsupported export request -> validation/conflict

## 7. Audit Requirements
Audit events required for:
- sensitive report exports

## 8. Tests Required
- tenant report includes only own-tenant employees
- daily classification returns correct present/leave/holiday/not_marked states
- department-specific holiday precedence affects report output correctly
- timezone-based business-date calculation is respected
- export endpoints remain tenant-scoped

## 9. SSOT Rule
Reporting code must remain downstream of attendance, leave, holidays, employees, and tenant timezone rules exactly as defined by their SSOTs.
