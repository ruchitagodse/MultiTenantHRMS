# Employee Office Migration Plan

## Summary

Migrate employee office linkage from text-based `employee.office` to ID-based `employee.officeId` without breaking live usage. The rollout should happen in stages: schema expansion, dual write, backfill, dual read, cutover, and cleanup. During the transition, old data keeps working and new data becomes safe.

## Implementation Tasks

### Phase 1: Schema Preparation

- [ ] Add nullable `officeId` to `Employee`.
- [ ] Add Prisma relation from `Employee.officeId` to `Office.id`.
- [ ] Add an index on `Employee.officeId`.
- [ ] Keep existing `employee.office` text column unchanged for transition.
- [ ] Generate and review migration SQL to confirm it is additive only.

### Phase 2: Service Layer Dual-Write

- [ ] Update employee create flow to resolve the selected office and save both `officeId` and `office` name.
- [ ] Update employee edit flow to resolve the selected office and save both `officeId` and `office` name.
- [ ] Define clearing behavior: when office is removed, set both `officeId = null` and `office = null`.
- [ ] Keep current validation rule that only active offices can be assigned.
- [ ] Ensure API response stays backward-compatible during transition.
- [ ] Keep existing office name field in responses, and optionally expose `officeId` for new consumers.

### Phase 3: Backfill Script

- [ ] Create a one-time backfill script for employees with `officeId IS NULL` and non-empty `office` text.
- [ ] Match employees to offices by `tenantId + trimmed office name`, case-insensitive exact comparison.
- [ ] If exactly one office matches, write `officeId`.
- [ ] If no office matches, do not guess; mark the employee as unmatched in the report.
- [ ] If multiple matches somehow exist in historical data, do not update automatically; mark as ambiguous.
- [ ] Produce a summary report with total scanned, total matched, total unmatched, total ambiguous, and sample rows for manual review.
- [ ] Make the script idempotent so it can be safely rerun.

### Phase 4: Read Path Migration

- [ ] Update office-dependent runtime paths to prefer `employee.officeId`.
- [ ] During transition, if `officeId` is missing, fall back to current text lookup using `employee.office`.
- [ ] Update work-schedule office resolution to use `officeId` first.
- [ ] Update attendance office resolution to use `officeId` first.
- [ ] Update announcement audience expansion to use `officeId`-linked employees once employee selection supports it.
- [ ] Update employee detail and list formatting to continue returning office name from relation when `officeId` exists.

### Phase 5: Validation and Cutover

- [ ] Run the backfill in a lower environment and review unmatched rows.
- [ ] Verify all new employee writes populate `officeId`.
- [ ] Verify existing employees with backfilled `officeId` resolve schedules and announcements correctly.
- [ ] Add an operational check or query to measure remaining employees with text office but null `officeId`.
- [ ] Once the remaining null count is acceptably low or manually resolved, switch business logic to rely on `officeId` as primary.
- [ ] Keep text fallback temporarily for safety after cutover.

### Phase 6: Cleanup

- [ ] Remove fallback text-based office matching from runtime services after the stability period.
- [ ] Stop writing `employee.office` text once all dependent consumers are migrated.
- [ ] Remove the old `employee.office` column in a later cleanup migration.
- [ ] Remove temporary backfill and reporting code.

## Public/API and Type Changes

- [ ] `Employee` model gains nullable `officeId`.
- [ ] Employee service inputs remain backward-compatible if current UI still sends office name; implementation resolves that to an office record internally.
- [ ] Employee outputs continue exposing office name for UI compatibility during transition.
- [ ] New internal rule: office-aware code should consume `officeId` when available.

## Test Plan

- [ ] Create employee with valid office populates both `officeId` and office name.
- [ ] Update employee office from one office to another updates both fields correctly.
- [ ] Clearing employee office nulls both fields.
- [ ] Inactive office cannot be assigned.
- [ ] Backfill maps exact case-insensitive matches correctly.
- [ ] Backfill skips unmatched office names and reports them.
- [ ] Backfill is idempotent on rerun.
- [ ] Work-schedule resolution uses `officeId` when present.
- [ ] Transitional fallback still works for employees not yet backfilled.
- [ ] Announcement audience resolution continues to include correct employees after migration.

## Assumptions and Defaults

- [ ] Office names are unique within a tenant, as enforced by the current schema.
- [ ] Backfill uses exact normalized name matching only; no fuzzy matching is allowed automatically.
- [ ] `officeId` remains nullable during the migration window.
- [ ] The existing office name field is preserved until all consumers are migrated and verified.
- [ ] Manual review is required for renamed, stale, or invalid office text values.
