# SSOT - Performance Contribution And Evidence
## Status: Code-backed boundary

**Module:** `performance`
**Core SSOT:** [`05_SSOT_performance.md`](05_SSOT_performance.md)
**Backlog:** [`docs/performance-backlog-new.md`](../../performance-backlog-new.md)

## Current Behavior

The current Performance implementation does not contain a dedicated Scrum Contribution attribute, Scrum task auto-fill, task-to-area mapping registry, weekly contribution cadence, or contribution roll-up engine.

Performance currently supports generic configurable columns and typed evidence attachments. An attachment is uploaded through the shared document uploader, stored as a tenant document, and referenced from a performance cell through `attachmentId`.

## Boundary

- Scrum remains the source of truth for Scrum tasks and activity.
- Performance does not currently auto-import Scrum activity or calculate a contribution rating from Scrum data.
- A performance attachment is evidence storage only; it is not an automatic score.
- Any future Scrum-to-performance integration must be specified and implemented through the performance backlog before being added here.

## Backlog-Only Items

Scrum evidence feeds, contribution area mapping, weekly cadence, rollups, and feedback timelines are planned behavior only unless separately implemented in code.
