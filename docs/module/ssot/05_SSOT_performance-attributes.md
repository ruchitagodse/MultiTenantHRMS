# SSOT - Performance Attributes And Columns
## Status: Code-backed implementation contract

**Module:** `performance`
**Core SSOT:** [`05_SSOT_performance.md`](05_SSOT_performance.md)
**Backlog:** [`docs/performance-backlog-new.md`](../../performance-backlog-new.md)

## Configurable Definition

Each tenant can configure performance definitions with ordered columns. A column contains:

- `dataType`: `text`, `rating`, `number`, `date`, `attachment`, or `computed`
- `filledBy`: `owner`, `employee`, `manager`, `hr`, or `system`
- `columnType`: `fixed`, `variable`, or `computed`
- display order and name
- rating limits where applicable
- computed operation, scope, and explicit source-column relationships

## Validation

- Rating values are whole numbers inside the configured range, defaulting to 1 through 5.
- Number and rating values are stored as numeric values.
- Date values must be valid dates.
- Computed columns cannot be manually edited.
- Unsupported actor/type combinations are rejected.
- Computed source columns must be compatible.
- Direct and indirect computed dependency cycles are rejected.
- Computed values are evaluated in dependency order.
- Text, date, and attachment columns are not scorable.

## Typed Cell Contract

- `text` -> `valueText`
- `rating`, `number`, `computed` -> `valueNumber`
- `date` -> `valueDate`
- `attachment` -> `attachmentId`

Both template cells and employee review cells link `attachmentId` to `TenantDocument`. The application validates tenant ownership and active document status. The attachment upload endpoint is `src/app/api/performance/attachments/route.ts`; the shared UI control is `src/components/performance/performance-attachment-input.tsx`.

The shared uploader validates file type, size, filename normalization, and file content signature before tenant-scoped storage. The migration is [`20260723000000_add_performance_review_attachment_ids/migration.sql`](../../../prisma/migrations/20260723000000_add_performance_review_attachment_ids/migration.sql).

## Not Implemented In This Contract

The old fixed CREATE attributes `Contribution`, `Alignment`, `Teamwork`, `Enhancement`, and `Empowerment` are not current code behavior. Any future fixed attribute model belongs in the backlog until implemented.
