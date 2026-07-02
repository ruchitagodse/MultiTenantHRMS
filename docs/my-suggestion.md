# My Suggestions — Observations & Findings for Developers

## Status: Working Draft
**Author:** ZCode review pass
**Date:** 2026-06-25
**Scope:** This file consolidates observations gathered by reading the SSOT docs (`docs/module/ssot/*`), the cross-module follow-up file (`docs/improvements.md`), the per-module improvement-staging docs, and the live codebase (`prisma/schema.prisma`, `src/modules/*`). Every finding here is grounded in either (a) an explicit "Open Decision" / "Pending task" in the docs, or (b) a concrete gap found in the code.

**Why this file exists:** The suggestions that would make UJustGrow more powerful are scattered across many docs (per-module Open Decisions sections, `improvements.md`, improvement-staging files). This file pulls them into one prioritized, developer-actionable list — each item names the file/line to touch, why it matters, and how to start.

**How to use it:** Each item is structured as **Observation → Why it matters → Where to look → How to fix**. Items are tagged with a tier (🔴 Tier 1 / 🟠 Tier 2 / 🔵 Tier 3) reflecting ROI, and a type (Gap = missing implementation; Decision = needs a product/owner call before coding).

---

## Tier 1 — Foundational unlocks (highest ROI, unblock many modules)

### 1. 🔴 [Decision] Performance OD-04 — Lock the rollup aggregation function (weekly→quarterly)
**Type:** Decision (blocking the scoring engine)
**Source:** `docs/module/ssot/05_SSOT_performance.md:239` (OD-04)

**Observation:** The performance SSOT's Delivery Phase 1 deliverable is *"Schema + pure scoring functions (`performance-scoring.ts`) + tests. No UI."* A codebase search for `performance-scoring.ts`, `rollup`, `rollUp`, `weeklyToQuarterly`, and `aggregateScore` returns **zero matches** — the scoring engine is not yet implemented, and the aggregation function that the entire roll-up chain depends on is still an open decision.

The open decision: **average vs weighted-by-recency** for rolling weekly scores up into quarterly (and beyond).

**Why it matters:** Cadence is the heart of the CREATE model (Invariant #4: "Cadence belongs to the attribute, not the appraisal"; Invariant #5: "Accumulate, don't re-rate"). Every higher-cadence score is a roll-up of lower-cadence ones. If this function is not locked and unit-tested *before* the quarterly/half-yearly/annual attributes are built, every downstream score becomes wrong-by-design and expensive to retrofit. This is the single cheapest-to-decide-now, most-expensive-to-fix-later item in the whole project.

**Where to look:**
- Spec: `docs/module/ssot/05_SSOT_performance.md` §6 (scoring) and §10 OD-04
- Implement here: `src/modules/performance/performance-scoring.ts` (does not exist yet — create it)

**How to fix:**
1. Get a product/owner decision on the function. Recommendation: **weighted-by-recency** (more recent weeks weigh heavier), because it reflects growth and avoids a single stale week dragging a whole quarter — and it is trivially switchable later if the test suite pins the behavior.
2. Create `src/modules/performance/performance-scoring.ts` as a **pure** module (no Prisma, no side effects) exporting `rollupScores(scores: Score[], opts)` plus the area-score and Final-Score helpers from SSOT §6.
3. Write `performance-scoring.test.ts` first (TDD). Cover: empty input, single week, gap weeks, weight boundary, and the locked function's exact numeric output. Invariant #5 must hold.
4. Only then proceed to SSOT Phase 4 (Contribution weekly flow).

---

### 2. 🔴 [Gap] Migrate Employee.office from free-text to a foreign key
**Type:** Gap (data integrity)
**Source:** `docs/improvements.md:52` (employees Task 1) + live schema

**Observation:** `Employee.office` is declared as free-text `String?` at `prisma/schema.prisma:1034`, even though a full `Office` model exists (line 2896) and the `AnnouncementAudience` table already references `Office` via a proper FK (`officeId`, line 1233). So the codebase has two patterns for the same concept — one typed, one free-text.

**Why it matters:** Free-text office means:
- no referential integrity (typos, "Mumbai" vs "mumbai", renames don't propagate);
- office timezone/location metadata (which `improvements.md:15,37` says attendance & holidays should reuse) **cannot be looked up** from an employee without a fragile name match;
- the announcement audience picker and the employee record disagree on what an "office" is.

This is a prerequisite for attendance-timezone fallback, location-aware holidays, and a correct org/office dashboard.

**Where to look:**
- `prisma/schema.prisma:1034` (`office String?`)
- `prisma/schema.prisma:2896` (`model Office`)
- `src/modules/employees/*` (employee create/update/validation)

**How to fix:**
1. Add `officeId String? @map("office_id")` + relation to `Employee`, keep `office` text column temporarily for backfill.
2. Write a one-time backfill script (`scripts/`) that matches existing `office` text → `Office.id` per tenant (case-insensitive, trimmed) and logs unmatched rows.
3. Validate create/edit against `Office` in the employee service (reject unknown office once backfill is clean).
4. Drop the `office` text column in a follow-up migration after a verification window. See SSOT `05_SSOT_employees.md` for the intended FK shape.

---

### 3. 🔴 [Gap] Migrate Employee.designation from free-text to a JobTitle foreign key
**Type:** Gap (data integrity)
**Source:** `docs/improvements.md:24` (job-titles Task 1) + live schema

**Observation:** `Employee.designation` is free-text `String?` (`prisma/schema.prisma:1024`), while a `JobTitle` catalog exists (`prisma/schema.prisma:539` shows `jobTitles JobTitle[]` on Tenant) and `AnnouncementAudience` already FK-references `JobTitle` (`jobTitleId`, line 1231). Same dual-pattern problem as office.

**Why it matters:** Designation drives grade/band reporting, approval routing, and announcement targeting. Free-text designation makes every one of those unreliable. `improvements.md:25` also flags that grade/band metadata should land on the job title once compensation scope expands — that only works if designation is a real reference.

**Where to look:**
- `prisma/schema.prisma:1024` (`designation String?`)
- `prisma/schema.prisma:539` (`jobTitles` relation on Tenant)
- `src/modules/job-titles/*` and `src/modules/employees/*`

**How to fix:** Mirror item #2 — add `jobTitleId` FK, backfill text→catalog, validate on write, then drop the text column. Coordinate with item #2 so both land in the same employee-schema migration pass.

---

### 4. 🔴 [Gap] Add Department parent-child hierarchy (org-chart readiness)
**Type:** Gap (org structure)
**Source:** `docs/improvements.md:19` (departments Task 1) + `docs/module/ssot/05_SSOT_departments.md:29` + live schema

**Observation:** `model Department` (`prisma/schema.prisma:2875-2894`) is **flat** — it has no `parentId` / self-relation. Yet the SSOT explicitly lists *"future parent-child hierarchy and org-chart compatibility"* and `improvements.md:20` notes department timezone should participate in attendance-timezone fallback.

**Why it matters:** A flat department list blocks:
- org-chart views,
- roll-up reporting (team → department → division),
- dotted-line / multi-reporting-line manager dashboards (the `employees` improvement at `improvements.md:53`),
- cascading announcements down a hierarchy.

**Where to look:**
- `prisma/schema.prisma:2875` (`model Department`)
- `docs/module/ssot/05_SSOT_departments.md` (intended hierarchy rules)

**How to fix:**
1. Add `parentId String? @map("parent_id")` + self-relation `parent` / `children` to `Department`, plus `@@index([parentId])`.
2. Add a cycle-prevention check in the department service (a department cannot be its own ancestor) — this is a common bug if skipped.
3. Decide (with owner) the depth limit / whether multiple parents are allowed; v1 recommendation: single-parent tree.
4. Build a recursive `getDescendantDepartmentIds()` helper for reporting/announcement fan-out.

---

## Tier 2 — High user-value feature gaps

### 5. 🟠 [Gap] Attendance admin-correction + audit-reviewed adjustment flow
**Type:** Gap (functional)
**Source:** `docs/improvements.md:64` (attendance Task 1)

**Observation:** The attendance SSOT supports employee self-marking but `improvements.md:64` flags that **admin correction and audit-reviewed attendance adjustment** flows are not yet implemented, and there is an open decision (`improvements.md:65`) on whether holidays/off-days should become rule-driven restrictions.

**Why it matters:** Missed punches and corrections are the #1 day-to-day HR support load. Without a correction + audit trail, support falls to direct DB edits (no audit) or is simply impossible. This is the biggest functional gap in the "Work" pillar.

**Where to look:**
- `docs/module/ssot/05_SSOT_attendance.md`
- `src/modules/attendance/*`
- `prisma/schema.prisma` (`AttendanceDay`, `AttendanceSession`, audit models)

**How to fix:**
1. Introduce an `AttendanceAdjustment` model: employee, day, requested by, reviewed by, before/after values, reason, status (pending/approved/rejected), audit link.
2. Preserve employee self-marking ownership (Invariant expectation from SSOT) — corrections are an *exception* path, not a parallel input.
3. Every approval writes an audit row (who/when/before-after). Per `03B_CROSS_CUTTING.md`, audit must be non-blocking on failure but never skipped.
4. Resolve open decision (`improvements.md:65`) on holiday/off-day restrictions before building the validator.

---

### 6. 🟠 [Gap] ESS workspace switcher for mixed-role users
**Type:** Gap (UX / authz)
**Source:** `docs/improvements.md:58` (ess-portal Task 1)

**Observation:** `improvements.md:58` notes the ESS portal needs a **workspace switcher** for future mixed-role tenant users (e.g., a person who is both `tenant_admin` and an `employee`).

**Why it matters:** Today a user with both an admin membership and an employee record must choose one context implicitly. A switcher lets one identity operate in admin and ESS contexts cleanly — a genuine UX differentiator and a correctness safeguard for role-gated access (Invariant #10, ESS-primary).

**Where to look:**
- `docs/module/ssot/05_SSOT_ess-portal.md`
- `docs/module/ssot/05_SSOT_memberhips-users.md` (the `memberships` → role model)
- `src/app` ESS vs tenant-admin route shells

**How to fix:**
1. Expose the user's active memberships on the session context; let them pick the active `membershipId` (and therefore role scope) via a switcher.
2. Ensure all role gates re-evaluate on switch; never trust a stale client-side role.
3. Keep the platform-admin context separate (platform admin sees config/metrics only — Invariant #10).

---

### 7. 🟠 [Gap] Asset Vendor Master integration + financial drawer enrichment
**Type:** Gap (already approved for planning)
**Source:** `docs/module/ssot/05_SSOT_asset-management-imporvement.md` §3.1 (Vendor Master) and §3.3 (Drawer enrichment)

**Observation:** The asset-management improvement-staging file has **two items still at "Approved for planning"** that would move asset management from a simple inventory to a full lifecycle/financial tracker:

- **§3.1 Vendor Master** — replace free-text `vendorDetails` with a tenant-scoped Vendor Master so rental/AMC and asset entries reference real vendor records. *(Open decisions: whether `vendorDetails` becomes legacy-only or vendor notes; whether vendor selection becomes required.)*
- **§3.3 Asset Details Drawer enrichment** — add Cost, Warranty, Rental, and AMC sections with conditional validation (e.g., `Is Rental = Yes` ⇒ vendor + dates + cycle + amount required). *(Open decision: meaning of `Warranty Cost` vs extended-warranty amount.)*

**Why it matters:** Financial tracking of assets (cost, warranty, rental, AMC) is what turns an asset register into an asset-management product. The Vendor Master is a hard dependency for both §3.1 and §3.3's vendor fields.

**Where to look:**
- Staging spec: `docs/module/ssot/05_SSOT_asset-management-imporvement.md` §3.1, §3.3
- Vendor Master spec: `docs/module/ssot/05_SSOT_vendor-master.md` (already exists)
- Canonical: `docs/module/ssot/05_SSOT_asset-management.md`
- Code: `src/modules/asset-management/*`, `src/modules/vendor-master/*` (if present)

**How to fix:**
1. Land Vendor Master first (it is the dependency). Enforce cross-tenant vendor validation.
2. Then build the drawer sections with conditional fields per §3.3 business rules; store rental/AMC as current-state + history records (mutually exclusive active commercial modes).
3. Close the two open decisions with the owner before coding the ambiguous fields.
4. After QA/UAT, merge finalized behavior into the canonical `05_SSOT_asset-management.md` per the staging file's merge-readiness checklist (§5).

---

## Tier 3 — Strategic / readiness

### 8. 🔵 [Gap] Subscription billing — first provider contract + checkout UI
**Type:** Gap (revenue path)
**Source:** `docs/improvements.md:46-48` + `docs/PLAN.md:195-201`

**Observation:** Billing is **schema-only** today (`plans`, `subscriptions`, `tenant_subscription_status` placeholders per `PLAN.md:197`). `improvements.md:47-48` lists finalizing the provider-facing contract and adding upgrade/checkout UI as pending.

**Why it matters:** This is the path to revenue. Without it the platform is functionally complete but commercially inert. Schema readiness is already done, so the remaining work is provider contract + UI, not architecture.

**Where to look:**
- `docs/module/ssot/05_SSOT_subscription-billing.md`
- `prisma/schema.prisma` (`Plan`, `Subscription` models)
- `src/app` platform-admin plan placeholders

**How to fix:** Pick a provider (Stripe is the default assumption), lock the plan/billing-history contract, then build tenant-admin upgrade + checkout. Webhooks must be idempotent (reuse the Redis idempotency helper referenced in `hire-backlog.md` / `03B`).

---

### 9. 🔵 [Decision] Hire module — 11 open decisions before full build
**Type:** Decision (configuration inputs)
**Source:** `docs/module/ssot/05_SSOT_hire.md:281` (§12 Open Decisions)

**Observation:** The hire module has a complete 24-story backlog (`docs/hire-backlog.md`) ready to execute, but `05_SSOT_hire.md` §12 lists **11 open decisions** that each have a named owner (Management / Commercial / HR Operations / Finance / Engineering). Notable blockers: approval-chain levels (#1), conversion-clause defaults (#2), BGV vendor (#3), GST/invoice format (#4), and the **Appendix B document matrix reconstruction** (#10 — the source table did not extract cleanly and is a best-effort guess).

**Why it matters:** These are configuration inputs, not engineering mysteries — but coding hire stories before they are resolved means rework. Resolving them is cheap (a decisions meeting); building on guesses is expensive.

**Where to look:**
- `docs/module/ssot/05_SSOT_hire.md:281-296` (the 11 decisions + owners)
- `docs/hire-backlog.md` (the ready backlog)

**How to fix:** Run a single decisions-gathering pass per owner; capture answers inline in the SSOT §12 (convert each to RESOLVED with the chosen value). Pay special attention to #10 — validate the Appendix B matrix against the original PRD before any onboarding-document story is built.

---

### 10. 🔵 [Decision] Performance OD-02 & OD-03 — close the remaining performance open decisions
**Type:** Decision
**Source:** `docs/module/ssot/05_SSOT_performance.md:237-238`

**Observation:** Two smaller performance open decisions remain alongside OD-04 (item #1):
- **OD-02:** "Teamwork" appears both as an attribute and as an Enhancement **area** — risk of double counting. Need to scope current-behavior vs growth.
- **OD-03:** Whether to add Hours + Evidence as visible columns in the exported Excel (the app already captures them).

**Why it matters:** OD-02 is a scoring-correctness risk (double-counting Teamwork would skew the Final Score). OD-03 is low-cost to resolve and improves export usefulness.

**Where to look:** `docs/module/ssot/05_SSOT_performance.md` §10 and the attributes SSOT `05_SSOT_performance-attributes.md`.

**How to fix:**
- OD-02: Define explicitly that the Teamwork *attribute* rating and a Teamwork *Enhancement area* are different objects and document that area scores feed the attribute only through the declared weight path (no implicit duplication). Add a test that asserts no source task contributes to both paths.
- OD-03: Default to including Hours + Evidence columns in the export (cheap, auditable); make it template-configurable if HR wants to hide them.

---

## Cross-cutting notes (apply to everything above)

- **Tenant scoping is non-negotiable.** Every new model/column must source `tenant_id` from server session context, never the request body; cross-tenant access returns **404** at the repository layer (Invariant #9, restated across all SSOTs and `hire-backlog.md` invariants).
- **Audit everything privileged.** Per `03B_CROSS_CUTTING.md`, audit writes record who/when/before-after and are non-blocking on failure but never skipped. The attendance-correction (item #5) and any billing/admin actions must follow this.
- **Soft-delete only.** No hard deletes on business data.
- **Pure scoring, then UI.** For performance specifically, SSOT Phase 1 demands pure functions + tests before any UI. Don't invert that order.
- **Keep the SSOT trustworthy.** For the asset items (#7), follow the staging→canonical merge process: implement, QA/UAT, then update the canonical `05_SSOT_asset-management.md` and remove the staging entry. Same discipline applies anywhere a decision is resolved — write the answer back into the SSOT's Open Decisions section.

---

## Recommended sequencing

If starting fresh, this order minimizes rework and maximizes unblocked modules:

1. **#1 (Performance OD-04)** — pure scoring engine + tests; unblocks the whole "Grow" pillar. *(no dependencies)*
2. **#2 + #3 together** — employee office + designation FK migration in one pass. *(no dependencies between them)*
3. **#4 (Department hierarchy)** — unlocks org-chart + roll-ups. *(independent of #2/#3 but same schema pass)*
4. **#5 (Attendance correction + audit)** — biggest "Work" pillar gap. *(can run in parallel with #6)*
5. **#6 (ESS workspace switcher)** — UX + role correctness.
6. **#7 (Asset Vendor Master + financial drawer)** — Vendor Master first, then drawer.
7. **#10 + #9 (decisions)** — resolve performance + hire open decisions in a single decisions pass.
8. **#8 (Billing)** — revenue path, once core is stable.

---

## Appendix: how this list was produced

Each finding was cross-checked against the live codebase, not just the docs, so that "suggested in docs" is distinguished from "actually missing in code":

| Finding | Doc source | Codebase confirmation |
|---|---|---|
| #1 Performance scoring absent | SSOT §11 Phase 1 | `performance-scoring.ts` not found; no `rollup`/`aggregateScore` symbols |
| #2 Employee.office free-text | `improvements.md:52` | `schema.prisma:1034` = `office String?` |
| #3 Employee.designation free-text | `improvements.md:24` | `schema.prisma:1024` = `designation String?` |
| #4 Department flat | `improvements.md:19`, departments SSOT | `schema.prisma:2875-2894` has no `parentId` |
| #5 Attendance correction gap | `improvements.md:64` | (functional gap) |
| #7 Asset vendor/financial | asset-improvement §3.1/§3.3 | staging doc status = "Approved for planning" |

Items #6, #8, #9, #10 are doc-driven (UX/strategic/decision) and don't have a single code line to point at; they are included because they materially affect how powerful the platform becomes.
