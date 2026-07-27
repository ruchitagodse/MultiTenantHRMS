# SSOT - Performance Module Core
## Status: Code-backed implementation contract

**Module:** `performance`
**Backlog:** [`docs/performance-backlog-new.md`](../../performance-backlog-new.md)

This four-file SSOT family describes the current code. Planned behavior belongs in the backlog and must not be documented as implemented.

## SSOT Family

- [`05_SSOT_performance.md`](05_SSOT_performance.md): tenant scope, templates, assignments, review workflow, typed persistence, and lifecycle.
- [`05_SSOT_performance-attributes.md`](05_SSOT_performance-attributes.md): configurable definitions, columns, validation, computed columns, and attachment values.
- [`05_SSOT_performance-contribution.md`](05_SSOT_performance-contribution.md): current contribution/evidence boundary; Scrum contribution rollups are not implemented.
- [`05_SSOT_performance-dashboards.md`](05_SSOT_performance-dashboards.md): implemented performance list, team, tenant, and ESS reporting surfaces.

## Tenant And Access Rules

- Performance definitions, columns, templates, rows, cells, assignments, reviews, score bands, and period settings are tenant-scoped.
- Tenant scope comes from the authenticated session.
- Cross-tenant records are treated as not found.
- Employees access their own assigned reviews through ESS.
- Managers access permitted direct-report reviews.
- HR-owned review access currently requires a tenant-admin session.
- Acting workflow roles are resolved server-side as `employee`, `manager`, or `hr`.

## Templates And Reviews

- Templates belong to a tenant and performance definition.
- Templates contain reusable rows and prepared fixed-column values.
- Ten default preparation rows are created.
- Templates support prepare, activate/close, assign, clone-forward, and review entry points.
- Employee review records are created from template assignments.
- Employee, manager, and HR cells are editable only by the matching current workflow actor.
- Reviews support save, submit, send-back, in-progress, and finalized states.
- Finalized reviews are read-only.
- Saves require a current `versionToken`; stale writes return a conflict.
- Stored completion states, computed values, final score, and score band are recalculated server-side.

## Period And Lifecycle

- Period settings include week start, fiscal-year start month, and default timezone.
- Period calculations use the configured timezone.
- Internal lifecycle processing is bounded and idempotent for due templates.

## API Boundary

The code exposes tenant definition/template/review APIs, ESS review APIs, manager/team access, score-band and period-setting APIs, performance attachment upload, and internal lifecycle processing.

## Audit Limitation

Performance actions currently emit structured application audit log events. Durable shared audit-record integration remains backlog work.

## Rule

Update this SSOT family when implemented code changes. Put desired but unfinished behavior only in [`docs/performance-backlog-new.md`](../../performance-backlog-new.md).
