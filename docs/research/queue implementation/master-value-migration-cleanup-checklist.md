# Master Value Migration Cleanup Checklist

This checklist is for the final cleanup phase after `Office`, `Job Title`, and `Leave Type` have been migrated and backfilled.

## Goal

Remove temporary fallback logic safely after enough runtime confidence, so the codebase fully depends on master IDs instead of legacy text columns.

## Scope

- `Employee.officeId` with legacy `Employee.office`
- `Employee.jobTitleId` with legacy `Employee.designation`
- `LeaveRequest.leaveTypeId` with legacy `LeaveRequest.leaveType`

## Checklist

- [ ] Confirm database setup scripts were applied in all environments
- [ ] Confirm backfill scripts were applied in all environments
- [ ] Confirm backfill reports show no unmatched or ambiguous rows
- [ ] Confirm new create/update flows always dual-write ID plus legacy text
- [ ] Confirm major read paths already prefer IDs over legacy text
- [ ] Monitor production or staging usage for rename-related issues

## Office Cleanup

- [ ] Search for remaining office-name remapping logic
- [ ] Replace remaining business-critical `employee.office` joins with `employee.officeId`
- [ ] Keep `employee.office` only as display fallback until all legacy rows are cleared
- [ ] After confidence, stop writing legacy `employee.office`
- [ ] Later, remove office-text fallback logic from runtime services

## Job Title Cleanup

- [ ] Search for remaining designation-based relationship logic
- [ ] Replace remaining business-critical `designation` joins with `jobTitleId`
- [ ] Keep `designation` only as display fallback until all legacy rows are cleared
- [ ] After confidence, stop writing legacy `designation`
- [ ] Later, remove designation-text fallback logic from runtime services

## Leave Type Cleanup

- [ ] Search for remaining leave-type text matching in business-critical flows
- [ ] Replace remaining request matching/grouping logic with `leaveTypeId`
- [ ] Keep `leaveType` text only as display fallback until all legacy rows are cleared
- [ ] After confidence, stop writing legacy `leaveType`
- [ ] Later, remove leave-type-text fallback logic from runtime services and import helpers

## Final Schema Cleanup

- [ ] Remove legacy fallback writes from service layer
- [ ] Remove legacy fallback reads from service layer
- [ ] Prepare a final schema cleanup script for old text dependency removal
- [ ] Run full regression checks for employees, announcements, leave, attendance, and imports
- [ ] Update architecture and mapping docs to mark these relations fully ID-based
