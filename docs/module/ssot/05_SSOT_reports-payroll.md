# SSOT - Payroll Attendance Reports
## Status: Implemented in Payroll module

**Owning module:** `payroll-management`
**Implementation:** `src/modules/payroll-management/payroll-management.service.ts`
**API:** `src/app/api/tenant/attendance/report/finalize`

## Scope

Payroll owns the attendance-report handoff used to prepare and freeze payroll inputs. It does not replace Attendance as the source of attendance events or daily session data.

## Implemented Behavior

- Prepare the monthly attendance summary for a payroll period.
- Show payroll-facing attendance summaries and breakdowns.
- Recalculate attendance before payroll inputs are frozen.
- Finalize/freeze attendance for the payroll period.
- Prevent changes that would invalidate a frozen payroll attendance summary.

## Rules

- The payroll period and attendance month must match.
- Attendance summary data is tenant-scoped.
- Finalized/frozen attendance is used as the payroll input source.
- Recalculation is blocked after payroll inputs reach the relevant frozen state.
- Missing frozen attendance summaries block downstream payroll processing.
- The attendance-report UI may hand off a summary containing absences only after the user explicitly acknowledges the warning by typing the exact, case-sensitive text `WARNING`.
- The warning explicitly identifies absent days as excluded from payable attendance and passed to payroll as LOP. It does not claim that absence is ignored by payroll; the configured salary-structure proration method determines the earnings impact.
- The absence acknowledgement is enforced only by the tenant attendance-report frontend. Payroll services and `POST /api/tenant/attendance/report/finalize` continue to accept the existing payload and do not independently reject absence.

## Boundary

Payroll attendance reporting is a payroll handoff, not a general employee report. Leave and holiday calculations remain owned by their source modules and are consumed through the Attendance/Payroll preparation flow.

The typed absence warning is a user-interface safeguard, not a payroll-period state, persisted approval attribute, or backend authorization rule.

There is currently no standalone `exportPayrollReport` contract or generic Reports module.
