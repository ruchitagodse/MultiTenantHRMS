# SSOT - Reports Index
## Status: Split by owning module

Report behavior is documented with the module that owns the source data and business rules:

- [Attendance Reports](05_SSOT_reports-attendance.md)
- [Employee Band Reports](05_SSOT_reports-employee-bands.md)
- [Payroll Attendance Reports](05_SSOT_reports-payroll.md)

There is no standalone generic Reports service in the current code. Future report contracts must use a module-specific SSOT filename and must identify the owning module.

The implementation backlog for unfinished report work remains the relevant module backlog. Planned leave reporting is not documented as implemented until a leave-owned report API exists.
