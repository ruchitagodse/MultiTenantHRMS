# Performance Backlog New

Status: active working backlog

Legacy references:
- `docs/performance-backlog.md`
- `docs/module/ssot/05_SSOT_performance.md`
- `docs/module/ssot/05_SSOT_performance-contribution.md`
- `docs/module/ssot/05_SSOT_performance-attributes.md`
- `docs/module/ssot/05_SSOT_performance-dashboards.md`
- `docs/06_DEV_STANDARDS.md`

Working rule:
- legacy docs are reference only
- this file is the active implementation backlog
- stories will be added step by step from the new product flow
- user-facing product term is `Performance Review`

Engineering rules:
- every relationship must use explicit primary key and foreign key references
- never use title, name, label, or other display text as a relationship key
- proper indexing is required for lookup, filter, sort, and relationship paths
- tenant-scoped tables must include indexes that support tenant-safe querying
- uniqueness rules must be enforced at the database level where applicable
- route handlers and server actions must call services
- services must own business rules, validation, and authorization
- repositories must stay tenant-scoped and data-access-only
- privileged writes must not live in client components
- external inputs must use schema validation
- expected business failures must use typed errors
- any product, contract, or cross-cutting change must update docs in the same change

## Cross-Cutting Hardening Plan

Status: agreed remediation plan. These items are fixed one by one in the order below. Each item names the stories it amends; when an item is implemented, fold its rules into those stories in the same change.

Scope note: `PERF-N10` (dashboards) is downstream of almost everything here. Do not edit it directly while fixing these; instead keep every item N10-compatible — N10 only *reads* stored authorization scope, stored progress flags, and stored final score/band, and never recomputes them.

**Fix order**

1. `H2` Typed cell value storage — data foundation
2. `H3` Per-template column snapshot — data foundation
3. `H1` Authorization model — highest risk; must be in place before `PERF-N5` exposes real review data
4. `H6` Completion / progress definition and stored flags
5. `H7` Computed engine: cycle check, ordered evaluation, scope-ready
6. `H4` Review submission and locking workflow — new story
7. `H5` Concurrent-edit safety
8. `H8` Timezone-correct period math
9. `H9` Idempotent and transactional clone / cron
10. `H10` Indexing, scale, and read model

---

### H1 · Authorization model (who can see and edit whose review)

- **Implementation status:** largely already built in `src/modules/performance-settings/performance-settings.service.ts` and verified correct. The manager direct-report check is enforced (`getEmployeePerformanceReview`), the employee path is self-scoped (`getEssEmployeePerformanceReview`), and the `hr` path requires a `tenant_admin` session (`assertTemplateViewAccess` → `ensureTenantAdmin`), so a regular employee cannot act as HR. This fix is therefore mainly **documenting the real contract into the stories and adding regression tests**, plus the two reconciliations below.
- **Problem (still worth locking):** the rules live only in code and the stories describe them vaguely ("owner can only see reviews they are allowed to manage"); without explicit contract + tests, a future change can quietly regress them and leak one employee's review to a coworker or a non-managing manager.
- **Decision:** the performance actor is derived server-side and is *not* a session role. The session only knows `tenant_admin | employee | platform_admin`; the performance actor (`employee | manager | hr`) is resolved from session + the employee graph, on every read and write. Resolve direct reports from `Employee.managerEmployeeId` (self-relation already exists); resolve the acting employee from `membershipId`.
- **Contract to document:**
  - **employee actor** = the session employee, scoped to *their own* employee performance review records only
  - **manager actor** = an `employee` session that manages the target via `managerEmployeeId` (direct reports, **one level only**); opening a non-direct-report is rejected
  - **hr actor** = a `tenant_admin` session, scoped to **HR-owned** reviews (not manager-owned ones)
  - the client-supplied `ownerPath`/actor selector **cannot escalate**: `hr` requires `tenant_admin`; `manager` requires the direct-report relationship; `employee` requires being that employee
  - filters may narrow results but never widen scope beyond the caller's resolved role
- **Reconciliations (the original plan over-simplified):**
  - Not "HR sees the whole tenant" in general — within this domain HR access is **ownership-scoped** to HR-owned reviews; managers additionally see HR templates *assigned to their own direct reports* (`managerHasTemplateVisibility`). Tenant-wide visibility is an `PERF-N10` (HR dashboard) concern, not the per-review access rule.
  - Non-report access *within the same tenant* currently returns `403` (Forbidden), while *cross-tenant* returns `404`. Keep `404` only for cross-tenant / non-existent; `403` is acceptable for a known-but-not-yours record. (If we later prefer not to disclose existence to a probing manager, switch the non-report case to `404` — a deliberate choice, not a silent one.)
- **Stories amended:** `PERF-N5`, `PERF-N6` (document + regression tests); `PERF-N10` reads the same resolved scope and stays unchanged here.

### H2 · Typed cell value storage

- **Problem:** how a cell stores its value is undecided; storing everything as text breaks scoring and aggregation later.
- **Decision:** cells store typed values in separate columns — `valueText`, `valueNumber` (decimal), `valueDate`, and `attachmentId` (FK into the existing document/asset storage). Exactly one is populated per cell, chosen by the column's `dataType`. Computed results live in `valueNumber`. No stringified numbers.
- **Stories amended:** define in `PERF-N1` data contract; implement template cells in `PERF-N3`; employee cells in `PERF-N5` / `PERF-N6`; `PERF-N9` aggregates `valueNumber`.

### H3 · Per-template column snapshot (replaces the "freeze column in Settings" idea)

- **Problem:** updating or deleting a column definition in Settings corrupts existing prepared templates and in-flight reviews.
- **Decision:** when a template is created, copy the relevant column definitions into a per-template column table; template and employee cells reference the *template's own* columns, never the master definition columns. Settings edits then affect only *new* templates, so Settings stays freely editable (no freeze rule needed). Computed formula source references are remapped to the copied columns at copy time.
- **Independence note:** this snapshot is about column *structure* and is separate from the `PERF-N7` period clone (which copies *values* forward). When N7 clones the next period, it carries the previous template's column snapshot forward, so a series stays consistent.
- **Stories amended:** `PERF-N1` (document master definitions as the editable catalog), introduce the per-template column table at `PERF-N2`/`PERF-N3`, and point all cells at template columns in `PERF-N3` / `PERF-N5` / `PERF-N6`.

### H4 · Review submission and locking workflow (NEW story, slot after `PERF-N6`)

- **Implementation status:** confirmed **not built**. Only *template* status exists (`draft | active | closed`); employee performance reviews have no per-review status, submit, lock, or send-back concept. This is a fully new story, drafted as `PERF-N6A`.
- **Problem:** `PERF-N6` only enforces role-based cell editing; there is no turn-taking, so the last save wins and nobody knows whose turn it is.
- **Decision:** model an explicit per-review stage/status implementing the relay: a per-template role order (only the roles actually present on that template), an explicit **Submit-to-advance** action, a **Send-back** action that reopens a prior role, and clear locked semantics. Lock happens on **Submit**, not when the next person merely starts typing. Editability becomes the H1 cell rule **and** a stage check (it must be that actor's turn); **Submit is gated on H6 completion** (a role can advance only when its part is `complete`).
- **Stories amended:** new story `PERF-N6A`, depends on `PERF-N6`; feeds `PERF-N8` overdue detection and `PERF-N10` review queue and progress.

### H5 · Concurrent-edit safety

- **Implementation status:** the "do not wipe other roles' cells" half is **already safe** — a save upserts only the cells in the request, and `normalizeEmployeeReviewCellValue` rejects any cell the actor may not edit, so other participants' cells are never blanked.
- **The real remaining risk:** there is **no version check**. Each save recomputes computed columns and the final score from the `review` snapshot it loaded at the start. If actor A loads, actor B saves, then A saves on stale data, A's recomputed derived values can overwrite B's with out-of-date numbers. The H4 relay narrows this window (a submitted role can't edit) but does not close it — two sessions of the same role, or owner activity overlapping a stage, can still race.
- **Decision:** add optimistic concurrency. The load returns a version token (a header `version` integer or `updatedAt`); the save must echo it; if the stored version has advanced, reject with a typed `409` conflict (reuse `ConflictError`) so the client reloads and re-saves against current data. This keeps derived values consistent. Bump the version on every successful save.
- **Stories amended:** `PERF-N6`.

### H6 · Completion / progress definition and stored flags

- **Implementation status:** partially built. `derivePerformanceReviewCompletionFlags` already exists and already returns a useful third state `na` (role has no variable columns). Two issues remain: (1) it is **derived on every read**, not stored, and (2) it uses **"any one cell filled = done"** semantics (`review.cells.some(...)`), which marks a role complete after a single entry.
- **Problem:** "filled by employee / manager / hr" is too loose (any-one-cell) and is recomputed on every list/dashboard load, which will not scale.
- **Decision:**
  - Define three explicit states per role, derived from saved values only (never manually toggled): `na` (no variable column for that role), `pending` (at least one variable cell across used rows still empty), `complete` (every variable cell for that role across all used rows has a saved value).
  - Measure over **used rows only** (the prepared template rows), ignoring unused rows.
  - **Store** the per-role states on the employee performance review header and recompute them on every save — the same point `PERF-N9` recomputes the final score. Lists and dashboards read the stored values.
  - Keep the existing `na` behavior.
- **Behavior change (LOCKED):** confirmed to tighten "complete" from *any one cell* to *all cells* across used rows. The old "yes" for a single entry now becomes `pending`; the role shows `complete` only when every one of its used-row cells is filled. The `na` state (role has nothing to fill) is preserved. This applies identically to the employee, manager, and HR roles.
- **Stories amended:** `PERF-N5` (define and store), `PERF-N6` (recompute and persist on save), `PERF-N10` (reads stored for progress and overdue).

### H7 · Computed engine: cycle check, ordered evaluation, scope-ready

- **Implementation status:** mostly already built. The operation whitelist, **direct** self-reference rejection (`validateComputedSourceColumns`), numeric source-compatibility checks, the `down_rows` scope with its own validation, memoized ordered evaluation, and a runtime cycle guard all exist. The scope parameter is already in place (`per_row` and `down_rows`), so `PERF-N9` totals already extend the same engine rather than needing a rewrite.
- **The real remaining gap:** the definition-time self-check only catches a **direct** cycle (`A → A`). An **indirect** cycle (`A → B → A`) passes definition validation and is only caught at runtime, where the resolver silently returns `null`. So an admin can build a broken formula and get no error — just empty scores.
- **Decision:** at definition save, walk the computed source graph and reject **indirect/multi-hop** cycles too, with a clear validation error. Keep the runtime null-guard as defence-in-depth, but a cycle should never pass validation in the first place. Ordered evaluation and the scope parameter are already correct and need no change.
- **Stories amended:** `PERF-N1` (extend the cycle rule to indirect cycles; document scope-aware ordered evaluation). `PERF-N6` and `PERF-N9` already share the built runtime — no behavior change there.

### H8 · Timezone-correct period math

- **Implementation status:** the `derivePeriodBounds` helper is well-built (weekly/monthly/quarterly/half/yearly, fiscal-year anchored, real month-end) but **entirely UTC-based** — no tenant timezone. It produces correct calendar dates, stored at UTC midnight.
- **The real risk:** because boundaries sit at UTC midnight, the "period has ended" comparison (the N8 lifecycle due-check) and the first-period anchor snapping roll over at UTC midnight, not the tenant's local end-of-day. For a non-UTC tenant (the holiday module defaults to `Asia/Calcutta`, UTC+5:30) a round can roll forward up to ~a day early. The rest of the app is already timezone-aware (holidays read `TenantSettings.defaultTimezone`); performance period math is not.
- **Decision:** treat `periodStart`/`periodEnd` as tenant-local calendar dates. Make the derivation, the first-period anchor snapping, and the lifecycle "has ended" comparison timezone-aware by reusing `TenantSettings.defaultTimezone` (as the holiday module does), comparing against tenant-local end-of-day rather than UTC midnight.
- **Stories amended:** `PERF-N7` (tenant-tz boundaries and anchor), `PERF-N8` (due-check against tenant-local end-of-day).

### H9 · Idempotent and transactional clone / cron

- **Implementation status:** mostly already built. Clone-forward runs inside one `$transaction`, checks for an existing successor by `[tenantId, seriesId, periodStart]` and returns it instead of duplicating, and closes the previous round with an already-closed-is-no-op guard. The lifecycle job isolates failures at both the per-tenant and per-template level (try/catch at each), processes tenants independently, and reads the secret from env.
- **Two real remaining gaps:**
  1. The scheduler secret is compared with a plain `providedSecret !== expectedSecret` (`internal-scheduler-auth.ts`), which is **not timing-safe**.
  2. The due-template scan (`listDuePerformanceReviewTemplatesForTenant`) has **no batching or per-run cap**, so a large backlog could time out a single run.
- **Decision:** compare the secret in **constant time** (timing-safe compare). Process due templates in **bounded batches with a per-run cap**; any overflow is picked up on the next run (idempotency already prevents duplicates). Keep the existing transaction, idempotency, and failure isolation as-is.
- **Stories amended:** `PERF-N7` (lock the transactional + idempotent contract — already implemented), `PERF-N8` (constant-time secret and batching).

### H10 · Indexing, scale, and read model

- **Implementation status:** mostly already satisfied. The cell tables are already indexed by `[tenantId, employeePerformanceReviewId]` and `[tenantId, performanceReviewDefinitionColumnId]`; the review header is indexed by template, employee, and score band; `Employee.managerEmployeeId` is indexed for manager-dashboard scoping; and the template series/period lookup is both indexed and unique. The stored final score and band already exist on the review header (`final_score`, `final_score_band_id`, `final_score_computed_at`).
- **What this fix actually depends on:** the remaining scale lever is **reading stored values instead of recomputing on every request**. Stored score is already present; stored progress arrives with **H6**. Once H6 lands, lists and dashboards read stored progress + stored score and never recompute per request.
- **Decision:** keep the existing indexes and carry them onto any new tables (the H3 per-template column tables, the H4 stage table). Rely on stored progress (H6) and stored score (N9). Add the denormalized dashboard read model (already suggested in `PERF-N10`) only if measured read performance later requires it — not now.
- **Stories amended:** `PERF-N5` (confirm indexes + read-stored), `PERF-N9` (score already stored/read), `PERF-N10` (reads stored; stays read-only and unchanged here).

## Story Queue

## PERF-N1 · Settings foundation: performance review definitions and column definitions

**Screen:** `/app/settings/performance`

**Goal:** Build the first settings layer for performance so the business can define:
- which performance reviews exist
- who owns each performance review
- which columns belong to each performance review
- who fills each column
- whether the column is fixed, variable, or computed

**Description**

Add a settings experience where admin users can manage a master table of performance review definitions and a second table of performance review column definitions.

This story is the starting point for the new performance review design.

The performance review definition decides:
- performance review name
- ownership: `hr` or `manager`

Example master records:
- `Contribution` -> `manager`
- `Teamwork` -> `manager`
- `Enhancement` -> `hr`
- `Alignment` -> `manager`
- `Empowerment` -> `manager`

The column definition decides:
- which performance review it belongs to
- column name
- `dataType`: `text | rating | number | date | attachment | computed`
- `filledBy`: `owner | employee | manager | hr | system`
- `type`: `fixed | variable | computed`
- display order

Column data types and scoring meaning:
- `text` -> assessments, comments, expectations -> not scorable
- `rating` -> score input from 1 to 5 -> scorable
- `number` -> hours, counts, numeric values -> scorable
- `date` -> timelines and dates -> not scorable
- `attachment` -> supporting documents/files -> not scorable
- `computed` -> derived from other columns using a supported operation and compatible source columns -> scorable

**Cell value storage and column snapshot (data foundation — H2, H3)**

This story locks two foundational decisions that every later grid story depends on. No cell tables are created here (cells begin in `PERF-N3`); this fixes the contract those tables must follow.

Typed cell values (H2):
- Every grid cell stores a typed value, never a single stringified value.
- A cell has separate, nullable fields: `valueText`, `valueNumber` (decimal), `valueDate`, and `attachmentId` (foreign key into the existing document/asset storage).
- Exactly one value field is populated per cell, selected by the owning column's `dataType`:
  - `text` -> `valueText`
  - `rating` -> `valueNumber`, constrained `1..5`
  - `number` -> `valueNumber`
  - `date` -> `valueDate`
  - `attachment` -> `attachmentId`
  - `computed` -> `valueNumber`, system-written only
- All numeric and computed scoring reads `valueNumber`. Nothing parses text into numbers anywhere.

Master definitions vs per-template snapshot (H3):
- `performance_review_definitions` and `performance_review_definition_columns` are the editable master catalog only.
- When a template is created (`PERF-N2`), the template copies the relevant column definitions into a per-template column table; template and employee cells reference the template's own columns, never the master definition columns.
- Editing or deleting a master column definition therefore affects only templates created afterward; existing templates and in-flight reviews are untouched. No freeze rule on the master catalog is required.
- Computed source-column references are remapped to the copied columns at snapshot time so a later master edit cannot leak into an existing template.
- The per-template column table itself is introduced in `PERF-N2`/`PERF-N3`; this story documents the master catalog as the source that gets copied.

**Business rules**

1. Performance review ownership controls where templates are created later:
- `manager` owned performance reviews will be created from ESS portal Manager section, for example `/ess/...`
- `hr` owned performance reviews will be created from tenant Work nav, for example `/app/work/performance`

2. `filledBy=owner` with `type=fixed` means:
- values are entered during template preparation
- template cannot move forward until fixed values are completed for each used row

3. `filledBy=employee|manager|hr` with `type=variable` means:
- values are not filled during settings
- they are filled later per assigned employee performance review instance

4. `filledBy=system` with `type=computed` means:
- value is system-derived
- value is never directly editable by a user

5. Column `dataType` controls whether the column is scorable:
- scorable: `rating`, `number`, `computed`
- not scorable: `text`, `date`, `attachment`

6. Computed columns in this story must support:
- operation from a controlled dropdown
- initial supported operations: `sum`, `average`, `min`, `max`, `multiply`
- source column picker filtered to operation-compatible columns
- internal default scope of `per_row`
- per-row examples such as `Score = Weightage * Rating`

7. Scope is not user-configurable in this story.

8. For this first phase, computed columns are numeric-only and must use a numeric result type.

9. Invalid combinations must be rejected server-side.
10. (H7) Computed columns must not form a dependency cycle, direct or indirect. Direct self-reference is already rejected; this extends rejection to multi-hop cycles (for example `A -> B -> A`) at definition save time, with a clear validation error. The runtime keeps a null-guard against any residual cycle as defence-in-depth, but a cycle must never pass definition validation.
11. (H7) The computed runtime is scope-aware (`per_row` now; `down_rows` aggregation arrives in `PERF-N9`) and evaluates computed-on-computed sources in dependency order with memoization, so totals extend the same engine rather than replacing it.

**Acceptance criteria**

1. `/app/settings/performance` shows a master section for performance review definitions.
2. User can create, edit, and list performance review definitions.
3. Each performance review definition stores `name` and `ownedBy`.
4. `ownedBy` accepts only `hr` or `manager`.
5. A second section allows column definitions to be created for a selected performance review.
6. Each column definition stores `performanceReview`, `columnName`, `dataType`, `filledBy`, `type`, and `displayOrder`.
7. `filledBy` accepts only `owner`, `employee`, `manager`, `hr`, or `system`.
8. `type` accepts only `fixed`, `variable`, or `computed`.
9. `dataType` accepts only `text`, `rating`, `number`, `date`, `attachment`, or `computed`.
10. `rating` input is constrained to `1..5`.
11. `owner + fixed` is allowed.
12. `employee/manager/hr + variable` is allowed.
13. `system + computed` is allowed.
14. Scorable behavior follows data type:
- `rating`, `number`, `computed` are scorable
- `text`, `date`, `attachment` are not scorable
15. Computed columns require operation and source column selection.
16. Computed column operation must be selected from a controlled dropdown, not free text.
17. Initial computed operations for this story are `sum`, `average`, `min`, `max`, and `multiply`.
18. Computed column scope is stored as `per_row` by default and is not exposed in the main form UI.
19. Source columns shown for a computed column must be filtered to operation-compatible columns only.
20. In this story, numeric computed operations may use only compatible numeric source columns such as `rating`, `number`, or compatible numeric computed columns if supported by the implementation design.
21. Row-aggregate behavior such as `down_rows` totals or footer summary calculations is not part of this story and will be handled later when the grid runtime is introduced.
22. Any unsupported combination is rejected with validation error.
23. Performance review definitions and column definitions are tenant-scoped.
24. Cross-tenant access returns `404`.
25. Create and update actions are audited.
26. The cell value contract is defined: each cell holds at most one of `valueText`, `valueNumber`, `valueDate`, or `attachmentId`, chosen by column `dataType` (H2).
27. `rating` and `number` values are stored in `valueNumber`; scoring never parses text.
28. Master column definitions are documented as an editable catalog that templates copy from, not reference live (H3).
29. The contract states that template and employee cells reference per-template column copies (introduced in `PERF-N2`/`PERF-N3`), not master definition columns.
30. (H7) A computed column forming an indirect dependency cycle (`A -> B -> A`) is rejected at definition save with a clear error, not only at runtime.
31. (H7) Computed evaluation resolves computed-on-computed sources in dependency order and is scope-aware (`per_row` now, `down_rows` later).

**Out of scope**

- template creation
- prepare grid
- employee assignment
- employee performance review instance creation
- workflow execution
- advanced computed scopes like `down_rows` or `across_sheets`
- runtime row-aggregate or footer-total calculations

These will be handled in later stories.

**Implementation notes**

- Keep this story limited to settings foundation only.
- Do not introduce cycle generation in this story.
- Do not design around the legacy performance schema.
- Use this story as the base for later template, prepare, and assign stories.

**Suggested tables**

- `performance_review_definitions`
- `performance_review_definition_columns`
- `performance_review_column_sources`

These three are the master catalog (H3). The per-template column snapshot table that cells actually reference is introduced in `PERF-N2`/`PERF-N3`, not here.

Final naming can be adjusted during implementation, but the behavior above is the contract.

Computed source column relationships must use explicit foreign key rows.
Do not store source-column relationships as JSON arrays or name-based links.

**Tasks**

- **Design data contract and validation rules — 4h**
  Define final table names, enum values, ownership rules, data types, scorable rules, computed-column config, initial operation dropdown values, source-column compatibility rules, valid `filledBy + type` combinations, audit expectations, and tenant-scope behavior. Also lock the H2 typed-cell contract (`valueText` / `valueNumber` / `valueDate` / `attachmentId`, one per cell by `dataType`) and the H3 master-catalog-vs-per-template-snapshot rule that later cell tables must follow.

- **Prisma schema for performance review definitions and columns — 4h**
  Add the new performance settings foundation tables and enums to Prisma, including tenant scope, ordering fields, timestamps, data type fields, computed operation metadata, internal default scope behavior, scoring flags or derived scoring behavior, and soft-delete support if needed by the project conventions.

- **Performance review definition service layer — 4h**
  Implement list/create/update behavior for performance review definitions with tenant scoping, validation, and audit hooks.

- **Performance review column definition service layer — 5h**
  Implement list/create/update behavior for column definitions tied to a selected performance review, including server-side validation for allowed `filledBy + type` combinations, supported data types, computed-column config, operation whitelist enforcement, source-column compatibility filtering, scoring constraints, and indirect computed-cycle rejection (graph walk, not just direct self-reference) for H7.

- **Settings API routes — 3h**
  Add route handlers for performance review definitions and performance review column definitions under `/app/settings/performance` support APIs with tenant/admin authorization and `404` cross-tenant handling.

- **Settings UI for performance review definitions — 4h**
  Build the master table UI for creating, listing, and editing performance review definitions with `name` and `ownedBy`.

- **Settings UI for column definitions — 5h**
  Build the second settings section for selecting a performance review and managing its columns with `columnName`, `dataType`, `filledBy`, `type`, `displayOrder`, and computed-column options where relevant. Computed UI should use an operation dropdown, filter source columns by compatibility, and keep scope hidden from the main form for this phase.

- **Tests — 4h**
  Cover valid/invalid ownership, supported data types, valid/invalid column combinations, scorable rules, computed-column validation, operation whitelist enforcement, source-column compatibility filtering, tenant scoping, cross-tenant `404`, and create/update behavior.

**Estimate:** about 33h

**Test cases**

- create performance review definition with `ownedBy=manager`
- create performance review definition with `ownedBy=hr`
- reject invalid `ownedBy`
- create valid `owner + fixed` column
- create valid `text` column
- create valid `rating` column with 1 to 5 scoring
- create valid `number` column
- create valid `date` column
- create valid `attachment` column
- create valid `employee + variable` column
- create valid `manager + variable` column
- create valid `hr + variable` column
- create valid `system + computed` column
- reject invalid data type
- reject rating definition outside `1..5` contract
- reject computed column without operation
- reject computed column without source column selection
- accept supported operation `sum`
- accept supported operation `multiply`
- store computed scope as internal default `per_row`
- reject unsupported operation value outside dropdown contract
- hide non-compatible source columns for numeric computed operations
- reject non-compatible source column selection server-side
- reject invalid `owner + variable` if not supported
- reject invalid `system + fixed`
- list only current tenant records
- cross-tenant read/update returns `404`
- cell value contract maps each `dataType` to exactly one value field (H2)
- `rating` and `number` contract resolves to `valueNumber`, not text
- master definitions are documented as the copy source; snapshot-behavior tests live in `PERF-N2`/`PERF-N3` (H3)
- reject a direct self-referencing computed column (already enforced)
- reject an indirect computed cycle `A -> B -> A` at definition save (H7)
- computed-on-computed source resolves in dependency order (H7)

## PERF-N2 · Template create, list, and action entry points

**Screen:** `/app/work/performance` for HR-owned performance reviews and `/ess/...` under the Manager section for manager-owned performance reviews

**Goal:** Let the correct owner create a reusable template from a performance review definition, list created templates with filters, and access the next actions:
- `Prepare`
- `Assign`
- `View Performance Review`

**Description**

After performance review definitions and column definitions exist, the owner should be able to create a template for a selected performance review.

Template creation must respect performance review ownership:
- if `ownedBy=hr`, template is created from `/app/work/performance` in the tenant Work nav
- if `ownedBy=manager`, template is created from `/ess/...` in the ESS portal Manager section

The create form stores:
- `templateName`
- `description`
- `cycleName`
- `cadence`
- `periodStart`
- `periodEnd`

After creation, templates appear in a list view with filters and action buttons.

**Business rules**

1. A template belongs to exactly one performance review definition.
2. Only the owner type allowed by the performance review can create that template.
3. New templates start in `draft` status.
4. Template list must support filtering and quick action access.
5. `Prepare`, `Assign`, and `View Performance Review` are entry points only in this story.
6. Their deeper behaviors will be implemented in later stories.
7. On create, the template snapshots its column set (H3): it copies the linked definition's columns into per-template column rows, remapping computed source references to the copied columns. All later prepare and review cells reference these per-template columns, never the master definition columns.

**Acceptance criteria**

1. Owner can open template create flow for a performance review they are allowed to manage.
2. Template create form includes:
- `templateName`
- `description`
- `cycleName`
- `cadence`
- `periodStart`
- `periodEnd`
3. Template must be linked to one performance review definition.
4. Template is created with `draft` status.
5. Template list is available after create.
6. Template list supports filters for:
- template name
- cycle name
- date range
- cadence
7. Template list columns are:
- Template name
- Description
- Cycle name
- Cadence
- Period start
- Period end
- Action
8. Action column shows:
- `Prepare`
- `Assign`
- `View Performance Review`
9. `Prepare` opens the prepare flow entry for that template.
10. `Assign` opens the assign-to-employee flow entry for that template.
11. `View Performance Review` opens the employee performance review list for that template.
12. Cross-tenant access returns `404`.
13. Create and update actions are audited.
14. Unauthorized owner path is rejected server-side.
15. Creating a template snapshots the definition's columns into per-template column rows (H3).
16. A later edit or delete of the master column definition does not change an already-created template.
17. Computed source references in the snapshot point at the copied per-template columns, not the master columns.

**Out of scope**

- prepare grid behavior
- assignment persistence rules
- employee performance review row editing
- workflow completion logic

Those are separate stories.

**Suggested tables**

- `performance_review_templates`
- `performance_review_template_columns` (H3 — the per-template column snapshot that cells reference)
- `performance_review_template_column_sources` (H3 — copied computed source links, remapped to the snapshot columns)

`performance_review_templates` should reference:
- `performance_review_definitions`

`performance_review_template_columns` should reference:
- `performance_review_templates`
- `performance_review_definition_columns` (origin pointer for traceability only; cells reference the snapshot column, not this origin)

**Tasks**

- **Design template contract and owner-path rules — 3h**
  Finalize template fields, ownership enforcement, status model, and which nav surfaces can create templates.

- **Prisma schema for templates — 4h**
  Add the template table with tenant scope, performance review reference, cadence, date fields, status, timestamps, and indexes needed for list filters.

- **Column snapshot on template create — 3h** (H3)
  Add the per-template column table (and copied computed source links), and copy the definition's columns into it on create, remapping computed source references to the copied columns. Cells in later stories reference these snapshot columns.

- **Template service layer — 5h**
  Implement create/list behavior with owner enforcement, `draft` default status, tenant scoping, and audit hooks.

- **Template list filtering logic — 3h**
  Add filter support for template name, cycle name, cadence, and date range.

- **Template API routes — 3h**
  Add route handlers for create/list behavior, including secure owner validation and cross-tenant `404`.

- **Template create UI — 4h**
  Build the create form with performance review selection and the required metadata fields.

- **Template list UI — 5h**
  Build the list table with filters and the `Prepare`, `Assign`, and `View Performance Review` action buttons.

- **Tests — 4h**
  Cover valid owner create path, invalid owner create path, list filters, draft default status, cross-tenant `404`, and action visibility.

**Estimate:** about 34h

**Test cases**

- HR can create a template for `hr` owned performance review
- manager can create a template for `manager` owned performance review
- HR cannot create manager-owned template if rule forbids it
- manager cannot create HR-owned template
- created template defaults to `draft`
- list returns only current tenant templates
- template name filter works
- cycle name filter works
- cadence filter works
- date range filter works
- action column shows `Prepare`
- action column shows `Assign`
- action column shows `View Performance Review`
- cross-tenant read/update returns `404`
- creating a template copies the definition columns into per-template column rows (H3)
- editing the master column definition afterward does not change the existing template
- computed source references in the snapshot point at the copied columns

## PERF-N3 · Prepare grid for fixed owner-filled columns

**Screen:** template action `Prepare`

**Goal:** Allow the template owner to prepare a reusable performance review template by filling only the fixed owner columns in a grid before the template can move forward.

**Description**

When the owner clicks `Prepare` from the template list, open a grid screen that shows:
- all columns for the selected performance review definition
- 10 default rows

Editability rules:
- columns with `filledBy=owner` and `type=fixed` are editable
- columns with `type=variable` are disabled
- columns with `type=computed` are disabled

This prepare step is used only for owner-entered reusable template values.
It does not capture employee-specific performance review values.

**Business rules**

1. Grid loads with all configured columns for the selected performance review.
2. Grid loads with 10 default rows.
3. More rows may be added later if needed, but the first version must show 10 rows by default.
4. Only `owner + fixed` cells are editable.
5. Variable and computed cells are visible but disabled.
6. Template cannot move forward until required fixed values are completed for each used row.
7. A row becomes a used row when the owner starts entering any fixed-column value for that row.
8. Validation applies only to used rows.
9. Data validation must follow the column `dataType`.
10. This step stores reusable template preparation values, not employee performance review instance values.
11. The grid renders from the template's snapshot columns (H3), not the master definition columns.
12. Each saved cell stores a typed value (H2): one of `valueText`, `valueNumber`, `valueDate`, or `attachmentId`, chosen by the column's `dataType`; `rating` and `number` write `valueNumber`.

**Acceptance criteria**

1. Clicking `Prepare` opens a grid for the selected template.
2. The grid shows all columns defined for the linked performance review.
3. The grid shows 10 rows by default.
4. `owner + fixed` cells are editable.
5. `employee/manager/hr + variable` cells are disabled.
6. `system + computed` cells are disabled.
7. User can save prepared values without activating the template.
8. Saved data is tied to the template.
9. Validation follows column `dataType`:
- `text` accepts text
- `rating` accepts `1..5`
- `number` accepts numeric input
- `date` accepts valid date
- `attachment` supports configured attachment input behavior
- `computed` cannot be manually edited
10. Template cannot move to the next usable state until required fixed values are complete for all used rows.
11. Incomplete unused rows do not block save.
12. Cross-tenant access returns `404`.
13. Save actions are audited.
14. The grid columns come from the template snapshot, so a master definition edit after template creation does not change this grid (H3).
15. Saved values use the typed cell fields; no value is stored as a stringified number (H2).

**Out of scope**

- assignment to employee
- employee performance review record creation
- workflow stages
- score calculation against employee records

**Suggested tables**

- `performance_review_template_rows`
- `performance_review_template_cells`

These should reference:
- `performance_review_templates`
- `performance_review_template_columns` (H3 — the per-template snapshot columns from `PERF-N2`, not the master definition columns)

`performance_review_template_cells` store typed values (H2): nullable `valueText`, `valueNumber`, `valueDate`, and `attachmentId`, exactly one populated per cell based on the snapshot column's `dataType`.

**Tasks**

- **Design prepare-grid persistence contract — 3h**
  Define how rows and prepared cell values are stored, how used rows are detected, and what completion means for this phase.

- **Prisma schema for template rows and cells — 4h**
  Add row/cell persistence for prepared template data with tenant scope, template reference, row ordering, and timestamps. Cells reference the per-template snapshot columns (H3) and store typed values via `valueText` / `valueNumber` / `valueDate` / `attachmentId` (H2), with a check that exactly one matches the column `dataType`.

- **Prepare grid service layer — 5h**
  Implement load/save behavior for template preparation, editable-cell enforcement, used-row detection, and server-side validation by column type.

- **Prepare completion validation — 3h**
  Add logic that determines whether the template is complete enough to move forward based on fixed-column completion across used rows.

- **Prepare API routes — 3h**
  Add endpoints for loading and saving the prepare grid with tenant scoping, owner checks, and cross-tenant `404`.

- **Prepare grid UI — 7h**
  Build the grid with all columns, 10 default rows, editable fixed cells, disabled variable/computed cells, save interaction, and inline validation display.

- **Tests — 5h**
  Cover editable fixed cells, disabled variable/computed cells, per-type validation, used-row detection, completion gating, and cross-tenant `404`.

**Estimate:** about 30h

**Test cases**

- prepare screen opens for valid template
- grid shows all configured columns
- grid shows 10 default rows
- `owner + fixed` cell is editable
- `employee + variable` cell is disabled
- `manager + variable` cell is disabled
- `hr + variable` cell is disabled
- `system + computed` cell is disabled
- text fixed cell saves correctly
- rating fixed cell rejects value outside `1..5`
- number fixed cell rejects non-numeric input
- date fixed cell rejects invalid date
- computed cell cannot be posted manually
- partially used row with missing required fixed cell blocks completion
- completely unused row does not block completion
- saved values reload correctly
- cross-tenant read/update returns `404`
- grid renders from the template snapshot columns, not master definition columns (H3)
- a master column definition edit after template creation does not change this grid
- rating cell persists to `valueNumber`; text cell persists to `valueText` (H2)

## PERF-N4 · Assign template to employee

**Screen:** template action `Assign`

**Goal:** Allow the template owner to assign a prepared template to employees so employee-level performance review records can be created and tracked for that template.

**Description**

When the owner clicks `Assign` from the template list, open an employee assignment screen for that template.

The owner should be able to:
- search employees
- select one or more employees
- assign the template
- review existing assigned employees
- unassign employees if needed for future handling rules

This action creates records in a separate table for template-to-employee assignment.

**Business rules**

1. Assignment happens only against a template.
2. One template can be assigned to many employees.
3. One employee can be assigned only once to the same template.
4. Assignments are tenant-scoped.
5. Assignment must validate that the employee belongs to the same tenant.
6. Assignment should validate that the employee is active.
7. Assignment is available only after the template is sufficiently prepared.
8. Owner permissions still follow the performance review ownership rule.
9. This story is about assignment records first.
10. Employee-level performance review creation behavior may happen immediately or in the next related story, but the assignment contract must support the later `View Performance Review` list.

**Acceptance criteria**

1. Clicking `Assign` opens the assignment screen for the selected template.
2. User can search employees by name or employee code.
3. User can assign one employee to the template.
4. User can assign multiple employees to the template.
5. Duplicate assignment for the same `template + employee` is rejected.
6. Inactive employees cannot be assigned.
7. Employees from another tenant cannot be assigned.
8. Existing assignments are shown in the assignment screen.
9. User can remove an assignment.
10. Assignment changes are audited.
11. Cross-tenant access returns `404`.
12. Assignment screen is blocked if the template is not sufficiently prepared.

**Suggested tables**

- `performance_review_template_assignments`

This should reference:
- `performance_review_templates`
- `employees`

**Tasks**

- **Design assignment contract and readiness gate — 3h**
  Define assignment rules, uniqueness rules, active-employee checks, and what prepare-complete state is required before assignment is allowed.

- **Prisma schema for template assignments — 3h**
  Add the template assignment table with tenant scope, template reference, employee reference, uniqueness, timestamps, and indexes for lookup.

- **Assignment service layer — 5h**
  Implement assign/list/unassign behavior with active employee validation, duplicate prevention, tenant scoping, and owner authorization.

- **Assignment readiness validation — 2h**
  Reuse or extend prepare completeness checks so assignment is blocked until the template is ready.

- **Assignment API routes — 3h**
  Add endpoints for listing, creating, and removing assignments with secure tenant and owner checks.

- **Assignment UI — 5h**
  Build the Assign screen with employee search, multi-select or repeated assignment flow, assigned employee list, and remove action.

- **Tests — 4h**
  Cover single assign, multi-assign, duplicate reject, inactive employee reject, cross-tenant `404`, remove assignment, and readiness gate.

**Estimate:** about 25h

**Test cases**

- assign one active employee successfully
- assign multiple active employees successfully
- duplicate assignment is rejected
- inactive employee is rejected
- employee from another tenant is rejected with `404`
- assigned employee list loads correctly
- assignment can be removed
- assignment blocked when template preparation is incomplete
- unauthorized owner path is rejected
- cross-tenant read/update returns `404`

## PERF-N5 · View performance review list and employee performance review records

**Screen:** template action `View Performance Review`

**Goal:** Show the owner a template-specific employee performance review list and provide an entry point into each employee performance review record in editable view mode.

**Description**

When the owner clicks `View Performance Review` from the template list, open a template-level performance review listing page.

The page should show all employee performance review records connected to that template.

The list should help the owner track progress by participant role using simple completion flags such as:
- filled by employee
- filled by manager
- filled by HR

Each row should provide a `View` action that opens the employee performance review form in editable mode for the appropriate role and stage.

**Business rules**

1. `View Performance Review` is template-specific.
2. The list is based on employees assigned to the template.
3. Each assigned employee must have one employee performance review record for that template.
4. The system must support employee-level tracking for:
- employee fill progress
- manager fill progress
- HR fill progress
5. Completion flags are derived from actual saved performance review values, not manually toggled.
6. The list must support filter by employee name and date range.
7. `View` opens the employee-level performance review form.
8. The form opens in editable mode only according to ownership, role, and later workflow rules.
9. Cross-tenant access returns `404`.
10. Owner can only see performance reviews they are allowed to manage.
11. (H1) The performance actor is resolved server-side from the session and the employee graph, never sent by the client as a role:
- employee actor = the session employee, scoped to their own reviews
- manager actor = an `employee` session that manages the target via `managerEmployeeId` (direct reports, one level only)
- hr actor = a `tenant_admin` session, scoped to HR-owned reviews
12. (H1) Access is scoped by ownership path plus relationship: the `hr` path requires a `tenant_admin` session and resolves only HR-owned reviews; the `manager` path requires an employee session and resolves manager-owned templates they created plus HR templates assigned to their direct reports.
13. (H1) A manager opening a review for a non-direct-report is rejected (`403` within tenant); cross-tenant remains `404`.
14. (H1) The client-supplied owner-path/actor selector cannot escalate privilege (an employee cannot act as `hr` or `manager`).
15. (H6) Per-role completion has three states, derived from saved values only (never manually toggled): `na` (the review has no variable column for that role), `pending` (at least one variable cell for that role across used rows is still empty), `complete` (every variable cell for that role across all used rows has a saved value). This refines the earlier yes/no: `yes` means `complete`, `no` means `pending`.
16. (H6) Completion is measured over used rows only (the prepared template rows); unused rows are ignored.
17. (H6) The per-role completion states are stored on the employee performance review header and recomputed on save (the same point `PERF-N9` recomputes the final score); the list reads the stored values rather than recomputing per request.

**Acceptance criteria**

1. Clicking `View Performance Review` opens the performance review list for the selected template.
2. The list supports filters:
- employee name
- date range
3. List columns are:
- employee name
- filled by employee
- filled by manager
- filled by HR
- action
4. Only employees assigned to the template are shown.
5. One employee appears only once per template performance review list.
6. `filled by employee` shows `yes/no` based on employee-entered values.
7. `filled by manager` shows `yes/no` based on manager-entered values.
8. `filled by HR` shows `yes/no` based on HR-entered values.
9. `View` action opens the employee performance review form.
10. The employee performance review record is linked to:
- template
- employee
- performance review definition
11. Cross-tenant access returns `404`.
12. View/open actions are auditable if required by module conventions.
13. (H1) Actor and scope are resolved server-side from the session, not from a client-supplied role.
14. (H1) A manager sees only direct reports; opening a non-report review is rejected (`403` within tenant).
15. (H1) An employee sees only their own reviews.
16. (H1) HR (tenant admin) access is limited to HR-owned reviews, not manager-owned ones.
17. (H6) `filled by employee/manager/hr` reflects the three-state completion (`na` / `pending` / `complete`).
18. (H6) A role with some but not all used-row cells filled shows `pending`, not `complete`.
19. (H6) A role with no variable columns shows `na`.
20. (H6) Completion states are read from the stored header values, not recomputed in the list query.
21. (H10) The review and cell tables stay indexed for tenant + review lookups and the list filter/sort paths so list and dashboard reads remain efficient as data grows (already present in schema; carry the same indexing onto any new tables).

**Suggested tables**

- `employee_performance_reviews`
- `employee_performance_review_rows`
- `employee_performance_review_cells`

`employee_performance_reviews` (the header) additionally stores the per-role completion states — `employeeCompletion`, `managerCompletion`, `hrCompletion`, each `na | pending | complete` — recomputed and persisted on save (H6).

These should reference:
- `performance_review_templates`
- `employees`
- `performance_review_definition_columns`

**Tasks**

- **Design employee performance review record contract — 4h**
  Define how one template produces employee-level performance review records, how row/cell data is copied or referenced, and how role completion flags are derived.

- **Prisma schema for employee performance review records — 5h**
  Add employee performance review header/row/cell persistence with tenant scope, template reference, employee reference, row ordering, timestamps, and indexes for list queries. The header stores the three-state per-role completion fields (`employeeCompletion` / `managerCompletion` / `hrCompletion`) for H6.

- **Employee performance review creation/load service layer — 5h**
  Implement record creation or ensure-on-read behavior for employee performance reviews tied to template assignments, plus list queries. Completion is the three-state `na | pending | complete` rule (H6) measured over used rows; the list reads the stored header states rather than recomputing per request.

- **Performance review list filtering logic — 3h**
  Add filtering by employee name and date range for the template-specific performance review list.

- **Performance review list and detail API routes — 4h**
  Add endpoints to list employee performance reviews for a template and open one employee performance review record securely with tenant and owner authorization.

- **Performance review list UI — 5h**
  Build the list page with filters, yes/no participant completion columns, and `View` action.

- **Employee performance review form shell — 5h**
  Build the initial per-employee performance review form shell in editable view mode, ready for later stories to apply detailed field editability rules.

- **Tests — 5h**
  Cover assigned-only visibility, one record per employee/template, completion-flag derivation, filters, cross-tenant `404`, and secure form access.

**Estimate:** about 36h

**Test cases**

- `View Performance Review` opens template-specific employee list
- only assigned employees are shown
- one employee appears once per template
- employee name filter works
- date range filter works
- `filled by employee` shows `yes` when employee values exist
- `filled by employee` shows `no` when employee values do not exist
- `filled by manager` shows `yes` when manager values exist
- `filled by manager` shows `no` when manager values do not exist
- `filled by HR` shows `yes` when HR values exist
- `filled by HR` shows `no` when HR values do not exist
- `View` opens the employee performance review form
- cross-tenant list access returns `404`
- cross-tenant performance review form access returns `404`
- unauthorized owner path is rejected
- employee list/view returns only their own reviews (H1)
- manager opening a non-direct-report review is rejected (H1)
- employee cannot open as an `hr` or `manager` actor (H1)
- HR (tenant admin) cannot view manager-owned reviews (H1)
- role with all used-row cells filled shows `complete` (H6)
- role with some used-row cells empty shows `pending` (H6)
- role with no variable columns shows `na` (H6)
- completion states are read from stored header values, not recomputed (H6)

## PERF-N6 · Employee performance review form and role-based fill behavior

**Screen:** employee performance review form opened from `View`

**Goal:** Make the employee performance review form truly usable by enforcing editable behavior based on:
- column definition
- `filledBy`
- `type`
- current actor

This story is where the employee-level performance review becomes the real working form.

**Description**

When an employee performance review record is opened, the form should render all rows and columns from the linked template and allow editing only for the actor who is responsible for a given variable column.

Edit rules should follow the column contract:
- `owner + fixed`
  - visible as prepared template value
  - not editable in employee performance review form
- `employee + variable`
  - editable by employee
- `manager + variable`
  - editable by manager
- `hr + variable`
  - editable by HR
- `system + computed`
  - visible but never editable

This story is about role-based editability and save behavior, not yet the final workflow engine.

**Business rules**

1. The employee performance review form renders from the selected employee performance review record.
2. Fixed values prepared at template level are visible in the employee performance review form.
3. Fixed values are read-only in the employee performance review form.
4. Variable values are editable only by the actor named in `filledBy`.
5. Computed values are always read-only.
6. Role-based editability must be enforced server-side, not only in the UI.
7. Data validation must follow the column `dataType`.
8. Computed values must be recalculated server-side on every successful save when one of their source values changes.
9. The load/save response must return the latest computed values so the UI reflects the recalculated state.
10. Save must preserve values already entered by other participants unless explicitly changed by the correct actor.
11. Cross-tenant access returns `404`.
12. Users must not be able to edit records they are not authorized to access.
13. (H1) Editability is doubly enforced: the actor is resolved server-side, and a cell is editable only when its column is `variable` and `filledBy` equals the resolved actor.
14. (H1) The acting role cannot be chosen by the client: `hr` requires a `tenant_admin` session; `manager` requires the direct-report relationship to the reviewed employee; `employee` requires the session to be that employee.
15. (H1) Load and save run the same authorization resolution; a save for a non-authorized record or a non-owned cell is rejected server-side.
16. (H6) On every successful save, the per-role completion states on the employee review header are recomputed (three-state `na | pending | complete` over used rows) and persisted, alongside any `PERF-N9` score recompute, and returned in the refreshed payload.
17. (H5) Concurrent-edit safety: a save writes only the caller's own authorized cells and never blanks another participant's cells (already enforced via targeted upsert plus actor-edit validation). In addition, the load returns a version token, the save must echo it, and a stale token is rejected with a typed `409` conflict so the client reloads — preventing a stale save from overwriting recomputed computed/final-score values with out-of-date ones. The version bumps on every successful save.

**Acceptance criteria**

1. Employee can open their own employee performance review form when allowed by the portal flow.
2. Manager can open assigned employee performance review forms they are allowed to manage.
3. HR can open employee performance review forms they are allowed to manage.
4. The form renders all rows and columns from the linked template.
5. Fixed template values are shown as read-only.
6. Employee variable columns are editable only by employee.
7. Manager variable columns are editable only by manager.
8. HR variable columns are editable only by HR.
9. Computed columns are shown but never editable.
10. Save validates by data type:
- `text` saves text
- `rating` saves only `1..5`
- `number` saves numeric values
- `date` saves valid date values
- `attachment` follows configured attachment input handling
- `computed` rejects manual save
11. After a successful save, any affected computed values are recalculated server-side and returned in the refreshed form payload.
12. Unauthorized edit attempts are rejected server-side.
13. Cross-tenant form access returns `404`.
14. Save actions are audited.
15. (H1) Acting role is derived from the session, not from request input.
16. (H1) A manager can load and save only direct-report reviews; a non-report attempt is rejected.
17. (H1) An employee can load and save only their own review.
18. (H1) HR edits are limited to HR-owned reviews and `hr`-`filledBy` cells.
19. (H6) After a save, the stored per-role completion states are updated using all-cells-filled-over-used-rows semantics and returned in the response.
20. (H6) Filling the last remaining cell for a role flips that role to `complete`; filling only some leaves it `pending`.
21. (H7) Computed values are evaluated in dependency order with memoization; a residual dependency cycle resolves to null rather than looping.
22. (H5) A save based on a stale version token is rejected with a typed `409` conflict, not silently applied.
23. (H5) A save writes only the actor's own cells and leaves other participants' cells unchanged.
24. (H5) After a conflict, reloading returns the current version and values so the actor can re-save.

**Suggested tables**

Use the tables introduced in earlier stories:
- `employee_performance_reviews`
- `employee_performance_review_rows`
- `employee_performance_review_cells`

Add a `version` field (or rely on `updatedAt`) on `employee_performance_reviews` for optimistic concurrency (H5), bumped on every successful save.

**Tasks**

- **Design role-based cell edit contract — 3h**
  Define exactly how `filledBy`, actor identity, and read-only behavior apply at the cell level in employee performance review records.

- **Performance review form load/save service layer — 6h**
  Implement secure load and save behavior for employee performance review records, including fixed-value rendering, role-based editable checks, and server-side validation. On save, recompute and persist the three-state per-role completion on the header (H6) and return it in the refreshed payload. Add optimistic-concurrency version checking (H5): return the version on load, reject a stale save with a typed `409` conflict, and bump the version on success.

- **Role authorization and access rules — 4h**
  Add or refine helper logic for employee own-access, manager report-access, and HR access for performance review records.

- **Computed and fixed cell protection — 3h**
  Ensure fixed and computed cells reject manual updates even if a client tries to post them.

- **Performance review form API routes — 3h**
  Add endpoints for secure load/save of employee performance review form data with tenant and actor validation.

- **Employee performance review form UI — 7h**
  Build the editable form with mixed read-only/editable cells, per-role behavior, validation feedback, and save handling.

- **Tests — 5h**
  Cover employee edits, manager edits, HR edits, fixed/computed protection, invalid type saves, unauthorized access, and cross-tenant `404`.

**Estimate:** about 31h

**Test cases**

- employee can edit `employee + variable` cell
- employee cannot edit `manager + variable` cell
- employee cannot edit `hr + variable` cell
- employee cannot edit `owner + fixed` cell
- employee cannot edit `system + computed` cell
- manager can edit `manager + variable` cell
- manager cannot edit `employee + variable` cell unless explicitly allowed later
- HR can edit `hr + variable` cell
- fixed prepared value is visible and read-only
- computed value is visible and read-only
- rating rejects values outside `1..5`
- number rejects non-numeric input
- date rejects invalid value
- computed cell manual post is rejected
- computed value refreshes after a source value changes and save succeeds
- unauthorized actor edit is rejected server-side
- cross-tenant form read/update returns `404`
- acting role is resolved server-side; a client-supplied role is ignored (H1)
- manager save on a non-direct-report review is rejected (H1)
- employee save on another employee's review is rejected (H1)
- employee cannot save `hr` or `manager` cells even if posted directly (H1)
- saving the last remaining role cell flips that role to `complete` (H6)
- saving one of several role cells leaves the role `pending` (H6)
- stored completion states are refreshed and returned after save (H6)
- computed-on-computed value resolves in dependency order on save (H7)
- a save with a stale version token is rejected with `409` (H5)
- a save leaves other participants' cells unchanged (H5)
- concurrent saves do not overwrite recomputed values with stale ones (H5)

## PERF-N6A · Review submission and locking workflow (submit / lock / send-back)

**Screen:** employee performance review form opened from `View` (the same form as `PERF-N6`), plus a status indicator on the `View Performance Review` list.

**Goal:** Turn the free-for-all editing of `PERF-N6` into an ordered relay. Each participating role fills their part, **submits**, which locks their cells and advances the turn to the next role. A **send-back** reopens an earlier role. This is the workflow engine the earlier stories deferred.

**Description**

`PERF-N6` lets each role edit only their own cells, but everyone can edit at any time and nobody knows whose turn it is. This story adds an explicit per-review workflow:

- a per-template **role order**, derived from the template's columns (only roles that actually have variable columns participate), sequenced `employee -> manager -> hr`
- a per-review **current stage** pointer and a per-stage status
- a **Submit** action that locks the current role's cells and advances to the next participating role
- a **Send-back** action that returns the review to an earlier role and reopens it
- a **finalized** state once the last participating role submits

This builds directly on H1 (who may act) and H6 (whether a role's part is complete). Editability now requires both the H1 cell rule and that it is the actor's turn. Submit is gated on H6 `complete`.

**Business rules**

1. The participating roles for a review are derived from the template's columns: a role participates only if it has at least one `variable` column. Owner/fixed and system/computed columns are not workflow actors.
2. The role order is fixed: `employee -> manager -> hr`, skipping any non-participating role.
3. Each review has a `workflowStatus` (`in_progress` or `finalized`) and a `currentStageRole` (the role whose turn it is, or null when finalized).
4. A role's cells are editable only when all hold: the H1 cell rule (`variable` column, `filledBy` equals the resolved actor), it is that role's turn (`currentStageRole` equals the actor), and the review is not finalized.
5. **Submit** is allowed only when the current role's H6 completion is `complete` (every used-row cell for that role is filled). Submitting locks that role's cells and advances `currentStageRole` to the next participating role.
6. When the last participating role submits, `workflowStatus` becomes `finalized` and all cells are locked.
7. **Send-back** returns the review to an earlier participating role: that role's stage reopens (cells editable again on its turn), `currentStageRole` moves back to it, and every stage after it reverts to `pending` so downstream input is re-confirmed against the corrected data.
8. Who can send back: the current actor can send back to the immediately previous participating role; HR (`tenant_admin`) on an HR-owned review, and the owning manager on a manager-owned review, may send back to any earlier participating role. Cross-tenant and non-authorized actors cannot.
9. Lock happens on Submit, never merely because the next person opened the form.
10. A finalized review is read-only for all roles until an authorized send-back reopens it.
11. Submit and send-back are tenant-scoped; cross-tenant access returns `404`, non-authorized actors are rejected.
12. Submit and send-back actions are audited (actor, from-stage, to-stage, review).
13. Stage transitions never bypass H1 authorization or H6 completion gating.

**Acceptance criteria**

1. Participating roles are derived from the template columns; a role with no variable column does not appear in the relay.
2. A new review starts `in_progress` with `currentStageRole` at the first participating role.
3. A role can edit its cells only on its turn; off-turn edits are rejected server-side even for the correct role.
4. Submit is rejected when the current role's part is not `complete` (H6).
5. Submit on a complete role locks that role's cells and advances to the next participating role.
6. Submitting the last participating role finalizes the review and locks all cells.
7. Send-back to an earlier role reopens that role and reverts later stages to `pending`.
8. Only authorized actors can send back per rule 8; others are rejected.
9. A finalized review is read-only until an authorized send-back reopens it.
10. The `View Performance Review` list shows the current stage / workflow status.
11. Submit and send-back are audited.
12. Cross-tenant submit or send-back returns `404`.

**Out of scope**

- notifications/reminders for whose turn it is (a later story; can build on this state)
- parallel multi-role stages (this story is a strict sequential relay)
- delegation of one role's cells to another actor
- score/band changes (handled by `PERF-N9`, recomputed on save regardless of stage)

**Suggested tables**

- extend `employee_performance_reviews` with `workflowStatus` (`in_progress | finalized`) and `currentStageRole` (`employee | manager | hr | null`)
- `employee_performance_review_stages` (tenant-scoped: review reference, role, sequence, stage status `pending | submitted`, `submittedByMembershipId`, `submittedAt`, timestamps)

Add an enum for `workflowStatus` and reuse `PerformanceReviewColumnFilledBy` (or a dedicated role enum) for the stage role. Add a uniqueness rule on `[employee_performance_review_id, role]` and an index for stage lookup.

**Tasks**

- **Design workflow contract — 4h**
  Finalize the participating-role derivation, the fixed order, the stage/status model, the Submit completion gate (H6), the send-back rules and who may trigger them, the revert-downstream-stages rule, and audit expectations.

- **Prisma schema for workflow state — 3h**
  Add the header workflow fields, the stage table, the enums, the uniqueness rule, and the lookup index; reversible migration. Initialize stages from participating roles when a review is created.

- **Workflow service layer — 7h**
  Implement submit and send-back with H1 authorization, the H6 completion gate on submit, stage advance/revert, finalize on last submit, and audit hooks. Integrate the stage check into the `PERF-N6` editability resolution.

- **Workflow API routes — 3h**
  Add endpoints for submit and send-back with tenant and actor authorization and cross-tenant `404`.

- **Form and list UI — 6h**
  Add Submit and Send-back controls to the review form, locked-cell and whose-turn indicators, and a workflow-status column on the `View Performance Review` list.

- **Tests — 6h**
  Cover role derivation, off-turn rejection, submit completion gate, advance and finalize, send-back reopen and downstream revert, send-back authorization, finalized read-only, audit, and cross-tenant `404`.

**Estimate:** about 29h

**Test cases**

- a role with no variable column does not participate in the relay
- new review starts `in_progress` at the first participating role
- correct role cannot edit off-turn
- submit is rejected when the role's part is not `complete` (H6)
- submit on a complete role locks its cells and advances the stage
- submitting the last role finalizes and locks the whole review
- send-back reopens the target role and reverts later stages to `pending`
- unauthorized actor cannot send back
- finalized review is read-only until an authorized send-back
- submit and send-back are audited
- cross-tenant submit or send-back returns `404`

## PERF-N7 · Cadence period settings, template series, and clone-forward engine

**Screen:** `/app/settings/performance` for tenant-wide period settings; template list at `/app/work/performance` and `/ess/...` reflect series lineage. The clone-forward behavior is a backend engine, invoked manually in this story and scheduled to run automatically in a later story.

**Goal:** Make a performance review template a recurring unit. Introduce tenant-wide cadence period settings, derive period boundaries from those settings, link successive periods into a series, and add a clone-forward engine that produces the next period's template from a finished one.

**Description**

Today a template is a single fixed period (`periodStart`/`periodEnd`). To support recurring reviews, this story adds:

- tenant-wide settings for how period boundaries are calculated
- a derivation helper that turns a cadence plus those settings into concrete period dates
- a series link so successive periods of the same review are connected
- a clone-forward service that creates the next period's template as a clone of the previous one

The recurring unit is the template itself. When a template's period ends, the clone-forward engine creates a new template in the same series for the next period, copies the structure and prepared fixed values and the employee assignments, leaves the variable cells empty, and closes the previous round.

Because each period is its own cloned template, data from past periods is naturally immutable — editing a future template never mutates a finished round.

This story delivers the engine and settings only. The automatic trigger that runs it on schedule is a later story.

For this backlog phase, the create flow from `PERF-N2` still stores explicit `periodStart` and `periodEnd`.
This story adds the derivation helper and recurring-series behavior used for clone-forward.
Whether the manual create flow later changes to an anchor-date-only flow is a separate future decision.

**Business rules**

1. Two tenant-wide performance period settings exist:
- `weekStartsOn`, default `monday`
- `fiscalYearStartMonth`, configurable `1..12`, default `4` (April)
2. Period settings are tenant-scoped and editable only by tenant admin.
3. Period boundaries are derived from cadence plus settings, never hardcoded:
- `weekly`: from `weekStartsOn` for 7 days
- `monthly`: first day to computed last day of the month
- `quarterly`: 3-month block counted from `fiscalYearStartMonth`
- `half_yearly`: 6-month block counted from `fiscalYearStartMonth`
- `yearly`: `fiscalYearStartMonth` for 12 months, minus one day
4. Month-end is always computed (handles 28, 29, 30, 31), never stored as a fixed day count.
5. The first period of a new template snaps to the full calendar period that contains the chosen start date, so every round is a clean comparable unit.
6. Every template belongs to a series. A newly created template starts a new series and is the series head, with no parent.
7. Template lifecycle status is shared across recurring behavior:
- `draft`: created but not yet ready for live use
- `active`: ready for live use in the current period
- `closed`: finished and immutable
8. Clone-forward creates a new template in the same series for the next period and copies:
- the linked performance review definition reference
- the prepared fixed owner-filled template cells
- the employee assignments
9. Clone-forward does not copy employee, manager, or HR variable values; the new round starts empty for those.
10. The next period's dates are derived from the previous `periodEnd` plus cadence using tenant settings.
11. The cloned template inherits prepared state: if fixed values are complete it becomes `active`, otherwise it stays `draft`.
12. Creating a successor closes the previous round (`closed`, read-only) once its successor exists.
13. Clone-forward is idempotent: at most one successor per template per period. Enforced by a uniqueness rule on the series plus period start.
14. Clone-forward respects ownership: an `hr`-owned series is rolled from the HR flow, a `manager`-owned series from the manager flow.
15. Settings and clone actions are tenant-scoped; cross-tenant access returns `404`.
16. Settings updates and clone-forward actions are audited.
17. (H8) Period boundaries are tenant-timezone aware: `periodStart`/`periodEnd` are tenant-local calendar dates, and both the derivation and the first-period anchor snapping are interpreted in the tenant timezone (reuse `TenantSettings.defaultTimezone`, as the holiday module does), so a round does not roll over at UTC midnight for non-UTC tenants. The current helper is UTC-only and must be made timezone-aware.
18. (H9) Clone-forward is atomic: creating the successor and closing the previous round happen in a single transaction, and closing an already-closed round is a no-op (defence against crashes and overlapping runs). Already implemented; this rule locks it.

**Acceptance criteria**

1. `/app/settings/performance` exposes tenant-wide period settings for `weekStartsOn` and `fiscalYearStartMonth`.
2. Only tenant admin can read and update period settings.
3. Period derivation returns correct boundaries for each cadence given the tenant settings.
4. `monthly` derivation returns the real last day for 28-, 30-, and 31-day months and for a leap-year February.
5. `quarterly`, `half_yearly`, and `yearly` boundaries shift correctly when `fiscalYearStartMonth` changes (for example April vs January).
6. The story does not require changing the `PERF-N2` manual template-create UX yet; the derivation helper is introduced for recurring-series behavior and future reuse.
7. A newly created template is assigned to a new series as the head with no parent.
8. Clone-forward creates a successor template in the same series linked to its parent.
9. The successor copies definition reference, prepared fixed cells, and employee assignments.
10. The successor has empty employee, manager, and HR variable cells.
11. The successor period dates equal the next cadence period derived from settings.
12. The successor is `active` when fixed values are complete and `draft` otherwise.
13. Creating a successor transitions the previous template to `closed`.
14. Running clone-forward twice for the same period does not create a duplicate successor.
15. An unauthorized owner path cannot trigger clone-forward.
16. Cross-tenant settings or clone access returns `404`.
17. Settings updates and clone-forward actions are audited.
18. (H8) For a non-UTC tenant timezone, period boundaries and the first-period anchor align to the tenant-local calendar, not UTC midnight (no day drift).
19. (H9) Clone-forward runs create-successor-and-close-previous in one transaction; a partial failure leaves neither a half-created successor nor an unclosed previous round.

**Out of scope**

- the scheduled trigger that runs clone-forward automatically (a later story)
- scoring, final score, and bands (a later story)
- dashboards (a later story)
- carrying forward employee-entered values from the prior period

**Suggested tables**

- extend `tenant_settings` (or a dedicated `performance_period_settings`) with `performance_week_starts_on` and `performance_fiscal_year_start_month`
- extend `performance_review_templates` with `series_id`, `parent_template_id` (nullable), and `auto_renew` (default true, exposed as `autoRenew` in service/API layers and consumed by the scheduler story)

Add a uniqueness rule on `[tenant_id, series_id, period_start]` and an index on `[tenant_id, series_id, period_start]` for lineage queries.

**Tasks**

- **Design period settings and series contract — 3h**
  Finalize setting names and defaults, derivation rules per cadence, first-period snapping, series and parent fields, shared status semantics, successor uniqueness, and audit expectations.

- **Period settings model and service — 4h**
  Add the tenant-wide settings with tenant scope and admin gating; list and update behavior with validation and audit hooks.

- **Period derivation helper — 5h**
  Implement a pure helper that derives period boundaries from cadence plus settings, including month-end computation, fiscal-year-anchored quarter/half/year math, and first-period snapping, computed in the tenant timezone (reuse `defaultTimezone`) so boundaries do not drift for non-UTC tenants (H8). Fully unit tested, including a non-UTC timezone case.

- **Prisma schema for series and settings — 3h**
  Add the settings fields, `series_id`, `parent_template_id`, `auto_renew`, the successor uniqueness rule, and the lineage index; reversible migration.

- **Clone-forward engine — 6h**
  Implement the service that creates the next-period successor, copies definition reference, prepared fixed cells, and assignments, leaves variable cells empty, derives the new dates, sets status from prepared completeness, closes the previous round, and enforces successor idempotency and owner-path authorization.

- **Settings and clone API routes — 3h**
  Add route handlers for period settings and for invoking clone-forward, with tenant and owner authorization and cross-tenant `404`.

- **Settings UI — 3h**
  Add the period settings controls to `/app/settings/performance`.

- **Tests — 5h**
  Cover derivation per cadence, month-end and leap year, fiscal-year shifts, series head assignment, successor copy behavior, empty variable cells, status from completeness, previous-round close, successor idempotency, owner-path authorization, tenant scope, and cross-tenant `404`.

**Estimate:** about 32h

**Test cases**

- update period settings as tenant admin
- reject period settings update from non-admin
- weekly period derives from `weekStartsOn` for 7 days
- monthly period returns last day for 30-, 31-, and 28-day months
- monthly period returns 29 Feb in a leap year
- quarterly period aligns to `fiscalYearStartMonth` April
- quarterly period aligns to `fiscalYearStartMonth` January
- half-yearly and yearly periods shift with fiscal start
- first period snaps to the full calendar period containing the start date
- new template is assigned a series head with no parent
- clone-forward creates a successor in the same series linked to its parent
- successor copies fixed prepared cells and assignments
- successor has empty employee, manager, and HR cells
- successor dates equal the next derived period
- successor is active when fixed values are complete
- successor is draft when fixed values are incomplete
- creating a successor closes the previous round
- running clone-forward twice does not duplicate the successor
- unauthorized owner path cannot trigger clone-forward
- cross-tenant settings or clone access returns `404`
- period boundaries align to the tenant-local calendar for a non-UTC timezone (H8)
- first-period anchor snapping uses the tenant timezone (H8)

## PERF-N8 · Cadence cron scheduler for automatic period roll-forward

**Screen:** none; this is a scheduled background job. Results are visible in the template list at `/app/work/performance` and `/ess/...` as new active rounds and closed previous rounds.

**Goal:** Run the clone-forward engine from the previous story automatically. When a template's period ends, the scheduler creates the next period's round and closes the finished one, with auto-close for non-recurring templates.

**Description**

The previous story provides the clone-forward engine but only on manual invocation. This story wires it to the existing scheduling approach via a protected internal endpoint at `src/app/api/internal/performance/lifecycle` (the scaffold directory already exists), invoked by the external scheduler.

On each run the job finds active templates whose `periodEnd` has passed and whose series has no successor for the next period yet, then:

- if `autoRenew` is true, invokes clone-forward to create the next round and close the finished one
- if `autoRenew` is false, closes the finished round without creating a successor

The job is tenant-aware, idempotent, and resilient: a failure for one template or tenant does not block the others.

This story does not introduce new period math or new clone behavior; it only schedules and triggers what the previous story already does.

**Business rules**

1. A protected internal endpoint under `src/app/api/internal/performance/lifecycle` triggers the lifecycle job; it is authorized by a shared scheduler secret, not a user session.
2. The job processes each tenant independently and never crosses tenant boundaries.
3. For each active template whose `periodEnd` has passed and whose series has no successor for the next period, the job runs the clone-forward engine.
4. Templates with `autoRenew = false` are closed at period end without creating a successor.
5. The job is idempotent: re-running it produces no duplicate successors, relying on the successor uniqueness rule from the previous story.
6. A successor that cannot become `active` because fixed values are incomplete is created as `draft` and surfaced for owner attention rather than silently activated.
7. A failure processing one template or tenant is logged and skipped; remaining work continues.
8. Every automatic roll-forward and close is audited.
9. The job respects series ownership; HR-owned and manager-owned series both roll forward under their own owner path.
10. (H8) "`periodEnd` has passed" is evaluated against tenant-local end-of-day (using the tenant timezone), not UTC midnight, so a round is not rolled forward a day early for non-UTC tenants.
11. (H9) The scheduler secret is read from env and compared in constant time (timing-safe), not with a plain string equality.
12. (H9) The lifecycle job processes due templates in bounded batches with a per-run cap, so a large backlog cannot time out a single run; overflow is picked up on the next run. Per-tenant and per-template failure isolation is preserved (already implemented).

**Acceptance criteria**

1. The internal lifecycle endpoint exists and rejects requests without the valid scheduler secret.
2. The job rolls forward every eligible active template whose period has ended.
3. A rolled-forward template gets a successor for the next derived period and the previous round is closed.
4. A template with `autoRenew = false` is closed at period end with no successor.
5. Re-running the job does not create duplicate successors.
6. A successor with incomplete fixed values is created as `draft`, not `active`.
7. A failure on one template or tenant does not stop processing of the rest.
8. The job never processes data across tenants.
9. Roll-forward and close actions are audited.
10. (H9) The secret check uses a constant-time comparison; a wrong secret is rejected without leaking timing.
11. (H9) A run processes at most a bounded batch of due templates; a backlog larger than the cap is completed across subsequent runs without duplicate successors.

**Out of scope**

- the clone-forward and period-derivation logic itself (delivered in the previous story)
- scoring and final score (a later story)
- dashboards (a later story)
- Scrum-driven evidence or auto-fill
- reminder notifications (can be added in a later story once lifecycle scheduling is stable)

**Suggested tables**

- reuse `performance_review_templates`, including the `auto_renew` database field exposed as `autoRenew` in service/API layers
- no new tables required; optionally record run outcomes through the existing audit log rather than a dedicated table

**Tasks**

- **Design lifecycle job and trigger contract — 3h**
  Define the scheduler secret authorization, the eligibility query for due templates, the per-tenant processing loop, idempotency, and failure isolation.

- **Internal lifecycle endpoint with secret auth — 4h**
  Implement the protected endpoint under `src/app/api/internal/performance/lifecycle` with shared-secret validation and a small reusable cron-auth helper. The secret comparison must be constant-time / timing-safe (H9), not plain string equality.

- **Roll-forward orchestration service — 5h**
  Implement the service that finds due templates per tenant, invokes the clone-forward engine or close-only based on `autoRenew`, isolates failures, and audits outcomes. Process due templates in bounded batches with a per-run cap so a large backlog cannot time out a run (H9); overflow is handled on the next run.

- **Scheduler registration — 2h**
  Register the endpoint with the external scheduler and document the cadence and secret configuration.

- **Tests — 5h**
  Cover secret enforcement, due-template selection, roll-forward and close-only paths, idempotent re-runs, draft-on-incomplete successors, failure isolation, and tenant isolation.

**Estimate:** about 23h

**Test cases**

- request without the scheduler secret is rejected
- eligible active template past its period end is rolled forward
- rolled-forward template gets a next-period successor and the previous round closes
- template with `auto_renew` false closes with no successor
- re-running the job creates no duplicate successor
- successor with incomplete fixed values is created as draft
- failure on one template does not stop the others
- the job never crosses tenant boundaries
- roll-forward and close actions are audited
- a round rolls forward only after tenant-local end-of-day, not at UTC midnight (H8)
- the scheduler secret is compared in constant time (H9)
- a backlog larger than the batch cap completes across runs without duplicates (H9)

## PERF-N9 · Final score, down-rows aggregation, and score bands

**Screen:** `/app/settings/performance` for the score-band legend and the per-performance-review final-score configuration. The final score and band are shown on the employee performance review form opened from `View` and in the `View Performance Review` list.

**Goal:** Turn the per-row grid values into a single per-employee final score using a configurable final-score method, map that score to a configurable score band (for example Poor to Excellent), and introduce the down-rows aggregation that the final score is built on.

**Description**

The settings stories established per-row computed columns but deferred any total that runs down the rows. This story introduces:

- down-rows aggregation: a computed column that produces one aggregate value over a source column across the review's used rows
- a per-performance-review final-score configuration that selects which scorable column carries the score and which final-score method turns it into a single number per employee
- a configurable final-score method that supports simple aggregation and weighted scoring without hardcoding one company's formula
- a tenant-wide, editable score-band legend that maps score ranges to labels
- final score and band shown on the employee performance review record and list

The final score and band are always derived from saved values and recomputed on save. They are never entered by hand. A performance review with no final-score configuration (for example a comment-only review) simply has no final score and is excluded from banding.

Because finished rounds are closed and immutable, each employee performance review keeps the final score and band that were current when it was last saved; later legend edits only affect rounds that are still active.

**Business rules**

1. Down-rows aggregation: a computed column may aggregate one source column over the review's used rows using a supported operation: `sum`, `average`, `min`, or `max`.
2. A down-rows source column must be a numeric-compatible scorable column (`rating`, `number`, or a compatible computed column).
3. Final-score configuration is per performance review definition and optional. When enabled it stores:
- a final-score method: `sum`, `average`, or `weighted_average`
- a final-score value column, which must be scorable (`rating`, `number`, or `computed`)
- an optional final-score weight column required only for `weighted_average`
4. The final score is computed across the review's used rows only.
5. For `sum`, the final score is the sum of scored values across used rows.
6. For `average`, the final score is the sum of scored values divided by the count of scored rows.
7. For `weighted_average`, the final score is `sum(value * weight) / sum(weight)` across used rows.
8. The weight column must be numeric-compatible (`number`, `rating`, or compatible computed numeric column), but product guidance should prefer `number`.
9. Only rows with a scored value contribute to the numerator.
10. For `weighted_average`, only rows with both a scored value and a valid weight contribute to the denominator.
11. If the denominator is zero, the final score is null, never zero.
12. The system must not hardcode one organization's scoring formula; weighted scoring is expressed through configuration and stored column relationships.
13. The score-band legend is tenant-wide and editable by tenant admin. Each band stores a label, a lower bound, an upper bound, a display order, and an optional color.
14. The legend is expressed in absolute final-score units (the same scale the final score is computed in). A default 1 to 5 legend is seeded and can be edited.
15. Bands must be contiguous, non-overlapping, and ascending; this is validated server-side.
16. A computed final score maps to exactly one band.
17. Final score and band are derived and recomputed on every save; they are never manually editable.
18. A performance review definition without final-score configuration produces no final score and no band, and is excluded from score surfaces.
19. Each employee performance review stores the last-computed final score and band so finished rounds remain stable; active rounds recompute against the current legend and configuration.
20. Final-score configuration, legend edits, and band-affecting recomputation are tenant-scoped; cross-tenant access returns `404`.
21. Final-score configuration and legend edits are audited.

**Acceptance criteria**

1. A computed column can be configured with down-rows scope, an operation, and a source column.
2. Down-rows aggregation returns the correct `sum`, `average`, `min`, and `max` over the used rows.
3. Down-rows rejects a non-numeric or non-scorable source column.
4. `/app/settings/performance` lets tenant admin enable final-score configuration for a performance review and choose the final-score method, value column, and weight column when the method is `weighted_average`.
5. The final-score value column must be scorable; a non-scorable selection is rejected.
6. `sum` computes over used rows only.
7. `average` divides by the number of scored rows only.
8. `weighted_average` computes `sum(value * weight) / sum(weight)` over eligible used rows only.
9. Empty or unscored rows do not contribute.
10. If no rows qualify, the final score is null.
11. `weighted_average` rejects missing weight-column configuration.
12. `weighted_average` rejects a non-numeric weight column.
13. `/app/settings/performance` lets tenant admin view and edit the score-band legend.
14. A default 1 to 5 legend is seeded for a new tenant.
15. The legend rejects overlapping, non-contiguous, or descending bands.
16. A computed final score maps to exactly one band.
17. A performance review with no final-score configuration shows no final score or band.
18. Final score and band appear on the employee performance review form and in the `View Performance Review` list.
19. Final score and band are recomputed on save and cannot be set manually.
20. A finished (closed) round retains its stored final score and band after a later legend edit.
21. An active round reflects the current legend and configuration on its next save.
22. Cross-tenant configuration or legend access returns `404`.
23. Final-score configuration and legend edits are audited.

**Out of scope**

- dashboards, trends, and cross-period comparison (a later story)
- per-performance-review band legends overriding the tenant legend
- custom formula builders beyond the supported final-score methods
- across-sheets aggregation
- weighting one performance review against another into an organization-wide score

**Suggested tables**

- `performance_review_score_bands` (tenant-scoped: label, lower bound, upper bound, sort order, optional color, timestamps)
- extend `performance_review_definitions` with `final_score_enabled`, `final_score_method`, `final_score_value_column_id` (nullable foreign key to a definition column), and `final_score_weight_column_id` (nullable foreign key to a definition column)
- extend `employee_performance_reviews` with `final_score` (nullable), `final_score_band_id` (nullable foreign key), and `final_score_computed_at`
- add an enum for final-score method (`sum`, `average`, `weighted_average`)
- down-rows reuses the existing computed scope, operation, and column-source tables

Add a uniqueness rule on the band sort order per tenant and an index for tenant-scoped legend lookup.

**Tasks**

- **Design scoring and band contract — 3h**
  Finalize down-rows operations, final-score configuration fields, method-based scoring rules, weighted-score semantics, null and denominator handling, legend shape and validation, stored-vs-derived behavior for closed rounds, and audit expectations.

- **Down-rows aggregation runtime — 5h**
  Extend the computed-value runtime to resolve down-rows columns over the review's used rows, with operation whitelist and source compatibility enforcement. Reuse the existing per-row resolution where possible.

- **Final-score computation service — 5h**
  Compute the final score from the configured method, value column, and optional weight column across used rows, dispatching `sum`, `average`, and `weighted_average`, ignoring unscored cells, returning null when nothing is scored or the weighted denominator is zero, and mapping the result to a band.

- **Score-band model and CRUD service — 4h**
  Add the tenant-wide legend with admin gating, contiguity and overlap validation, default seed, and audit hooks.

- **Prisma schema for scoring and bands — 3h**
  Add the band table, the definition final-score fields, the employee-review score snapshot fields, and the final-score method enum; reversible migration.

- **Settings UI for bands and final-score config — 5h**
  Build the legend editor and the per-performance-review final-score configuration controls, including a method dropdown, a value-column selector, and a conditional weight-column selector.

- **Surface final score and band — 3h**
  Show the stored final score and band on the employee performance review form and the `View Performance Review` list.

- **Tests — 5h**
  Cover down-rows operations and source validation, final-score method dispatch and null handling, weighted-score validation and denominator behavior, legend validation and seed, band mapping, exclusion of unconfigured reviews, closed-round stability, recompute-on-save, tenant scope, and cross-tenant `404`.

**Estimate:** about 33h

**Test cases**

- down-rows `sum` aggregates the source column over used rows
- down-rows `average`, `min`, and `max` return correct values
- down-rows rejects a non-numeric or non-scorable source column
- enable final-score configuration with a scorable source column
- reject a non-scorable final-score source column
- final score is computed over used rows only
- `average` divides by scored cells and ignores empty cells
- `weighted_average` computes correctly over used rows
- rows with score but no weight are excluded from the weighted denominator
- zero total weight returns a null final score
- `weighted_average` rejects missing weight-column configuration
- `weighted_average` rejects a non-numeric weight column
- review with no scored cells has a null final score
- default 1 to 5 legend is seeded for a new tenant
- legend rejects overlapping bands
- legend rejects non-contiguous bands
- final score maps to exactly one band
- final score band mapping works for weighted final score
- review with no final-score configuration shows no final score or band
- final score and band appear on the form and the list
- final score and band cannot be set manually
- closed round keeps its stored final score and band after a legend edit
- closed round keeps its stored weighted final score after a legend edit
- active round reflects the current legend on next save
- cross-tenant configuration or legend access returns `404`
- final-score configuration and legend edits are audited

## PERF-N10 · Progress, score, and trend dashboards

**Screen:** an employee dashboard under `/ess/performance`, a manager dashboard, and an HR dashboard under the tenant workspace.

**Goal:** Give each role a read-only dashboard that shows performance review progress (who has filled what), current scores and bands, and trends across successive periods.

**Description**

Earlier stories produce everything a dashboard needs: completion flags per role, a final score and band per employee performance review, and a series link that connects successive periods. This story assembles those into three role-scoped surfaces.

- The employee dashboard shows the person's own assigned reviews, their progress, their current score and band, and their score trend across periods.
- The manager dashboard shows the manager's direct reports, their progress and scores, a queue of reviews waiting for the manager's input, and a team trend.
- The HR dashboard shows tenant-wide band distribution, round and series status with completion percentages and overdue rounds, and trends, filterable by department, office, and performance review.

Every dashboard is read-only. It never recomputes scores on its own; it reads the stored final score and band so the numbers always match the rest of the system. All writes continue to flow through the existing review and save contracts.

**Business rules**

1. Each dashboard is read-only; no dashboard writes review data.
2. Role scope is resolved server-side, never from the calling screen:
- an employee sees only their own data
- a manager sees self plus direct reports, resolved by manager relationship
- HR and tenant admin see the whole tenant
3. Progress is derived from saved values using the per-role completion flags; it is never manually toggled.
4. Scores and bands are read from the stored final score and band; dashboards do not recompute them independently.
5. Trends use the series link to order a review's periods chronologically and plot the final score per period.
6. A trend point exists only for periods that have a computed final score; periods without a score are shown as gaps, not zero.
7. Dashboards support filters: by performance review, by series, and by period or date range; the HR dashboard also filters by department and office.
8. The manager review queue lists only reviews awaiting this manager's input.
9. The HR status view flags rounds whose period has ended but whose required parts are incomplete as overdue.
10. Displayed numbers are rounded for presentation.
11. A manager requesting a non-report, or any cross-tenant request, returns `404`.
12. Filters narrow results but never widen scope beyond the caller's role.

**Acceptance criteria**

1. The employee dashboard returns only the requesting employee's data.
2. The employee dashboard shows assigned reviews with the employee's own progress.
3. The employee dashboard shows the current score and band for completed reviews.
4. The employee dashboard shows a score trend across periods of a series.
5. The manager dashboard returns self plus direct reports only, with no cross-team leakage.
6. The manager dashboard shows per-report progress and current scores.
7. The manager review queue lists only reviews awaiting the manager's input.
8. The manager dashboard shows a team trend across periods.
9. The HR dashboard is tenant-scoped and shows tenant-wide band distribution.
10. The HR dashboard shows round and series status with completion percentages.
11. The HR dashboard flags overdue rounds where the period has ended and required parts are incomplete.
12. The HR dashboard filters by department, office, and performance review without crossing the tenant boundary.
13. Trend points appear only for periods with a computed final score; missing periods are gaps, not zero.
14. Dashboard scores equal the stored final score and band (no independent recompute).
15. A manager requesting a non-report returns `404`.
16. Any cross-tenant dashboard request returns `404`.
17. All dashboard surfaces are read-only.

**Out of scope**

- changing any review, score, or configuration from the dashboard
- exporting dashboard data to a file
- organization-wide scoring that weighs one performance review against another
- Scrum-driven activity panels or evidence signals

**Suggested tables**

- no new tables are required; dashboards read from the existing employee performance review records, their stored final score and band, the per-role completion flags, the template series link, and assignments
- if read performance requires it, add a denormalized progress-and-score read model updated on save rather than computing on every dashboard request

**Tasks**

- **Design dashboard contracts and scoping — 3h**
  Define the data shape for each role surface, the role-scoping rules, the trend series query, the overdue rule, and the supported filters.

- **Employee dashboard query — 4h**
  Assemble own assigned reviews, progress, current score and band, and the per-series score trend.

- **Manager dashboard query — 5h**
  Assemble direct-report progress and scores, the review queue awaiting the manager, and the team trend, scoped by manager relationship.

- **HR dashboard query — 5h**
  Assemble tenant-wide band distribution, round and series status with completion percentages and overdue flags, and trends, with department, office, and performance review filters.

- **Dashboard API routes — 4h**
  Add read-only endpoints for the three surfaces with server-side role scoping and cross-tenant `404`.

- **Employee dashboard UI — 5h**
  Build the ESS dashboard with progress, score and band, and trend.

- **Manager dashboard UI — 5h**
  Build the manager dashboard with the report list, review queue, and team trend.

- **HR dashboard UI — 5h**
  Build the HR dashboard with band distribution, status board, trends, and filters.

- **Tests — 5h**
  Cover own-only employee scope, manager report-only scope, HR tenant scope, progress derivation, score and band read-through, trend gaps, overdue detection, filter scoping, non-report `404`, and cross-tenant `404`.

**Estimate:** about 41h

**Test cases**

- employee dashboard returns own data only
- employee dashboard shows progress for assigned reviews
- employee dashboard shows current score and band
- employee dashboard shows a score trend across periods
- manager dashboard returns self plus reports only
- manager dashboard shows per-report progress and scores
- manager review queue shows only reviews awaiting the manager
- manager dashboard shows a team trend
- HR dashboard shows tenant-wide band distribution
- HR dashboard shows round and series completion percentages
- HR dashboard flags overdue rounds
- HR dashboard filters by department and office within the tenant
- trend shows a gap, not zero, for a period without a final score
- dashboard scores equal the stored final score and band
- manager requesting a non-report returns `404`
- cross-tenant dashboard request returns `404`
- all dashboard surfaces are read-only

## Maintenance (out of band — not a performance feature)

### MNT-1 · Dependency security upgrades (post-merge)

Status: tracked, deferred until after the in-flight merge settles. Surfaced by `npm audit` while adding Recharts (Recharts itself is clean — it appears in no vulnerable path). All findings are pre-existing transitive debt. Do **not** run `npm audit fix --force` mid-merge — both fixes are breaking major upgrades.

**Findings that touch runtime**
- `next-pwa` → workbox → rollup-plugin-terser → `serialize-javascript` (critical RCE advisory). Build-time PWA/service-worker tooling only, not a runtime surface — low real-world risk.
- `firebase-admin` → @google-cloud/storage → teeny-request → `uuid <11.1.1` (moderate). Only triggers with an attacker-controlled `buf` to uuid v3/v5/v6, which firebase-admin does not expose — low real-world risk.

**Dev-only (never shipped to users)**
- `esbuild`, `vite`, `brace-expansion` — build/test tooling; the known dev-server advisories that do not apply to deployed code. Bump opportunistically.

**Planned work**
- Upgrade `firebase-admin` to `^14` (clears the uuid / @google-cloud chain). Major version — review release notes.
- Upgrade `next-pwa` to a workbox-7-clean release (clears the serialize-javascript chain). Major version.

**Test steps after upgrading**
- Auth: platform login, tenant login, session cookie issue/verify, ESS login.
- Storage / firebase-admin paths: any file upload/download and admin SDK calls.
- PWA: production build succeeds, service worker / manifest generates, offline shell loads.
- Re-run `npm audit --omit=dev` and confirm the critical/high runtime chains are cleared.
