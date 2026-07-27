# SSOT - Performance Dashboards And Reporting
## Status: Code-backed implementation contract

**Module:** `performance`
**Core SSOT:** [`05_SSOT_performance.md`](05_SSOT_performance.md)
**Backlog:** [`docs/performance-backlog-new.md`](../../performance-backlog-new.md)

## Implemented Reporting

The current code provides performance reporting for:

- tenant review lists
- employee self-service review lists
- manager/team performance views
- tenant performance summaries
- review status and workflow state
- employee, manager, and HR completion states
- final score and score band summaries
- finalized versus in-progress counts

Dashboard data is read from stored performance review state. Authorization scope is resolved server-side and cannot be widened by client filters.

## Access

- Employees see their own permitted reviews.
- Managers see permitted direct-report reviews and team views.
- Tenant-admin/HR workflows can access the tenant-scoped reporting APIs allowed by the current implementation.
- Platform-admin is not granted individual review narrative access through this module.

## Not Implemented In This Contract

The old employee/manager/HR dashboard specification based on fixed CREATE attributes, cadence rollups, contribution charts, feedback timelines, and Excel reporting is not current code behavior. Those items remain backlog work unless implemented and verified in the source.
