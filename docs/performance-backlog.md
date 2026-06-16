# Performance Module — Development Backlog (Jira)

> **Source of truth:** the performance SSOT family — `module/ssot/05_SSOT_performance.md` (overview/spine), `-contribution` (Scrum-fed Contribution), `-attributes` (Alignment/Teamwork/Enhancement/Empowerment), `-dashboards` (role surfaces).
> **How to use:** each `PERF-*` heading = one Jira **Story**; the **Tasks** become **Sub-tasks** (hours = original estimate); **Acceptance Criteria** and **Test cases** paste into the story. Every story must satisfy the Invariants below — they are not restated per story.

## Invariants — Definition of Done for EVERY story (`performance` §0A)
1. **Engagement-first, no-surprise** — feedback is shared with the appraisee continuously and visible in real time; the appraisal is a summary, never an ambush.
2. **Template vs instance are separate** — templates are reusable config; appraisals are per-employee-per-cycle instances.
3. **Snapshot on cycle open** — template structure is copied onto the instance; later template edits never mutate open/finalized appraisals.
4. **Cadence belongs to the attribute** — Contribution weekly; Teamwork/Enhancement quarterly; Alignment/Empowerment half-yearly; aggregates annually.
5. **Accumulate, don't re-rate** — higher-cadence scores are computed roll-ups of lower-cadence ones.
6. **Scrum is an evidence feed, not the scorer** — it auto-fills facts and shows read-only signals; it never computes or auto-fills a rating.
7. **Humans own judgment** — self-assessment (employee), manager assessment + rating (manager), Alignment HR assessment (HR).
8. **Area score = Rating × Weightage; Final score = per-attribute-weighted aggregate of scored attributes**; Empowerment is comment-only and excluded.
9. **Tenant-scoped + audited + soft-delete**; cross-tenant access → **404**.
10. **ESS-primary, role-gated** — employee/own, manager/team, HR/tenant, platform/config-only (no narratives).
11. **Final Reviewer is a distinct sign-off** — only the named reviewer transitions an appraisal to `finalized`.

## Epics & sequence
- **EPIC PERF-FND — Foundation:** PERF-1, PERF-2
- **EPIC PERF-CFG — Configuration:** PERF-3, PERF-4
- **EPIC PERF-CYC — Cycles & workflow:** PERF-5, PERF-6
- **EPIC PERF-CON — Contribution (Scrum):** PERF-7, PERF-8
- **EPIC PERF-ATT — Subjective attributes:** PERF-9, PERF-10
- **EPIC PERF-DSH — Dashboards & Final Score:** PERF-11, PERF-12, PERF-13
- **EPIC PERF-XC — Cross-cutting:** PERF-14

---

# EPIC PERF-FND — Foundation

## PERF-1 · Performance data, audit & scoring foundation
**SSOT:** `performance` §3/§6/§9 + `03B` · **Points:** 8
**Description:** Stand up the tenant-scoped data layer for performance — Prisma base for the template layer (`appraisal_templates`, `_attributes`, `_areas`, `_score_bands`, `area_mappings`, `values_charters`) and instance layer (`appraisal_cycles`, `appraisals`, `_attribute_results`, `_area_responses`, `appraisal_actions`, `_feedback_events`, `_rollups`), audit + soft-delete, the snapshot-on-open helper, and the pure scoring engine, all behind route→service→repository scaffolding.
**Acceptance Criteria:**
1. Every performance table includes `tenant_id`, sourced from server session, never the request body.
2. Cross-tenant access returns **404** (not 403) at the repository layer.
3. Template-layer and instance-layer tables exist with the SSOT minimum fields.
4. A snapshot helper copies the template structure onto the cycle/instance at open and is immutable thereafter.
5. `performance-scoring.ts` computes area score as `rating × weightage` (null rating → null score, not zero-with-error).
6. Attribute score = normalized weighted aggregate of its area scores.
7. Final score = aggregate of `scored = true` attributes weighted by `attribute_weight`; Empowerment excluded.
8. Score→band mapping uses `appraisal_score_bands`; defaults seed as 1–1.9 Poor … 4.6–5 Excellent.
9. Audit-write helper records who/when/before-after and is **non-blocking**; soft-delete hides but preserves history.
10. Migration applies cleanly and is reversible.
**Tasks:**
- **Design performance schema foundation & conventions — 6h** — Cross-cutting columns (`tenant_id`, `status`, timestamps, `deleted_at`), shared enums (`cadence`, attribute `mode`, `appraisals.status`), the template/instance split, and an ERD/notes doc covering snapshot-on-open and tenant-timezone dates.
- **Implement base Prisma models + migration — 7h** — Add all template + instance models with `tenant_id` indexes and the SSOT minimum fields; generate a reversible migration; verify clean apply on a fresh DB.
- **Tenant-scoped repository base layer — 5h** — Base repo injecting `tenant_id` from `SessionContext`, rejecting client-supplied tenant_id, returning **404** on cross-tenant access; list/get/create/update/soft-delete primitives.
- **Pure scoring engine + band mapping — 6h** — `performance-scoring.ts`: `areaScore = rating × weightage`, attribute aggregate, `finalScore` (per-attribute weight, exclude Empowerment), `mapToBand(score, bands)`. No hardcoded values; fully unit-tested.
- **Snapshot-on-open helper — 4h** — `snapshotTemplate(templateId)` → frozen JSON copied onto `appraisal_cycles.template_snapshot` and per-instance attribute/area snapshots.
- **Audit + soft-delete utils — 3h** — `writeAudit(event, before, after, actor)` non-blocking; soft-delete primitives; typed errors (`NotFound→404`, `Validation`, `Conflict`, `Forbidden`).
- **Foundation unit/integration tests — 5h** — cross-tenant→404, snapshot immutability, scoring math, band mapping, audit-failure-doesn't-roll-back, soft-deleted-hidden-but-queryable. **(≈36h)**
**Test cases:** cross-tenant read → 404 · area score = rating × weightage · final score excludes Empowerment & uses per-attribute weight · score maps to correct band · snapshot unchanged after template edit · audit failure doesn't roll back primary write.

## PERF-2 · Performance roles & portal access
**SSOT:** `performance` §4 / §0A.10–11 / `03B` · **Points:** 3
**Description:** Role-scoped access for performance — employee (own), manager (self + direct reports via `employees.manager_employee_id`), HR/tenant-admin (whole tenant + config), platform-admin (config/metrics only, no narratives), plus the named Final Reviewer identity per appraisal.
**Acceptance Criteria:**
1. An employee can read/write only their own appraisal data.
2. A manager sees self + direct reports only; no cross-team leakage.
3. HR/tenant-admin see the whole tenant and own template/cycle config.
4. Platform-admin sees adoption/config metrics only; narrative columns are stripped.
5. Capabilities resolve in the service layer, never from the calling panel.
6. `/ess/performance` is visible to all employees (self); `/app/performance` gated to manager/HR.
7. `/app/settings/performance` gated to HR/tenant-admin.
8. Direct-report resolution uses `employees.manager_employee_id`.
9. Only the named `final_reviewer_employee_id` can perform the final sign-off.
10. Functional access requires a valid tenant membership.
**Tasks:**
- **Capability resolver + helpers — 6h** — `resolvePerformanceCapabilities(ctx)` + helpers (`canViewOwn`, `canReviewReport(employeeId)`, `canAdminTemplates`, `canFinalSignoff(appraisal)`); panel-agnostic, service-layer.
- **ESS + workspace route gating — 4h** — Gate `/ess/performance`, `/app/performance`, `/app/settings/performance` by capability; wire into shells.
- **Platform-admin field-stripping — 3h** — Metrics query that excludes self/manager/hr assessment + feedback bodies.
- **Tests — 4h** — employee sees own only · manager sees reports only · HR tenant-wide · platform-admin gets no narratives · non-final-reviewer blocked from sign-off. **(≈17h)**
**Test cases:** employee → own only · manager → reports only, no cross-team · HR → tenant-wide · platform-admin → no narrative fields · only named final reviewer can sign off.

---

# EPIC PERF-CFG — Configuration

## PERF-3 · Appraisal templates, attributes, areas & score bands
**SSOT:** `performance` §3/§5 + `performance-attributes` §3 · **Points:** 8
**Description:** HR-configurable template editor: attributes (key, weight, `mode` rated/comment_only, `scored`, `cadence`, `visible_fields`), areas (name, weightage, expectations, milestone), and the editable score-band legend. Optional per-department template scoping. Seed the five CREATE attributes as a default template.
**Acceptance Criteria:**
1. Templates are tenant-scoped, optionally `department_id`-scoped, with draft/published/archived status.
2. Attributes carry `mode`, `scored`, `cadence`, `attribute_weight`, `visible_fields`, ordered by `display_order`.
3. Areas carry `weightage`, `expectations`, optional `milestone`, attached to an attribute.
4. Score bands editable; seed defaults 1–1.9 Poor … 4.6–5 Excellent.
5. Enhancement areas/weightages are department-customizable.
6. Empowerment seeds as `comment_only`, `scored = false`.
7. Alignment seeds with the HR-assessment visible field and weightage 1.
8. A template can't be used by a live cycle unless `published`.
9. Validation: weightage in range, ≥1 area per rated attribute, sane total weights.
10. Cross-tenant template access → 404.
**Tasks:**
- **Template/attribute/area CRUD service + API — 7h** — `upsertAppraisalTemplate`, `setTemplateAttributes`, `setAttributeAreas`, `setScoreBands`; tenant-scoped, HR-gated; publish/archive lifecycle.
- **Validation rules — 4h** — weightage range, ≥1 area per rated attribute, total-weight sanity, published-before-use; surfaced as `ValidationError`.
- **Seed default CREATE template — 4h** — Idempotently seed the 5 attributes + their default areas/weightages, modes (Empowerment comment_only), cadences, and the default score bands.
- **Template editor UI — `/app/settings/performance` — 7h** — Add/remove/reorder attributes, edit areas + weightages, toggle visible fields, edit score legend, publish.
- **Tests — 5h** — defaults seed correctly · Empowerment unscored · publish-gate · validation rejects bad weights · dept-scoped Enhancement · cross-tenant 404. **(≈27h)**
**Test cases:** default template seeds 5 attributes with correct modes · Empowerment `scored=false` · unpublished template can't open a cycle · invalid weightage rejected · cross-tenant → 404.

## PERF-4 · Values charter & Scrum area-mapping registry
**SSOT:** `performance-attributes` §3 + `performance-contribution` §3/§5 · **Points:** 5
**Description:** Tenant-level `values_charter` (mission/vision/culture/values) referenced by Alignment expectations, and the admin-owned `area_mappings` registry (label/project/epic/keyword → area) that powers Scrum auto-filing, including employee-proposed mappings pending admin approval.
**Acceptance Criteria:**
1. One `values_charter` per tenant, editable by HR/tenant-admin.
2. Alignment area expectations resolve from the charter; a missing charter yields a setup-required state, not a zero score.
3. `area_mappings` stores `match_type` (`label`/`project`/`epic`/`keyword`), `match_value`, `approved`.
4. Suggested `area:*` labels documented; one area label per task convention.
5. Employee drag-corrections may propose a mapping; it activates only when `approved`.
6. A mapping is template-scoped and points to a valid area.
7. Mapping edits are audited.
8. Resolution priority is label > project/epic > keyword (consumed by PERF-7).
9. Charter edits are audited and versionable.
10. Cross-tenant charter/mapping access → 404.
**Tasks:**
- **Values charter model + CRUD — 4h** — `values_charters` table + `upsertValuesCharter`; Alignment expectations reference it.
- **Area-mapping registry + CRUD — 5h** — `area_mappings` CRUD with `approved` gate; `listAreaMappings(templateId)`; admin approval flow for proposed mappings.
- **Admin UI — `/app/settings/performance` — 4h** — Charter editor + mapping table (approve/reject proposed rows, set match type/value).
- **Tests — 4h** — Alignment resolves charter · missing charter → setup-required · proposed mapping inactive until approved · cross-tenant 404. **(≈17h)**
**Test cases:** Alignment expectations pull from charter · missing charter → setup-required (not zero) · proposed mapping inactive until approved · mapping points to valid area · cross-tenant → 404.

---

# EPIC PERF-CYC — Cycles & workflow

## PERF-5 · Appraisal cycle generation & scheduling
**SSOT:** `performance` §2/§5/§6 + `03B` · **Points:** 8
**Description:** Open cycles per cadence, snapshot the template, generate one appraisal per in-scope employee (with manager + final-reviewer resolved), and schedule the whole lifecycle (open → notify → close → roll-up) on the existing cron infra. Includes weekly→annual roll-up computation.
**Acceptance Criteria:**
1. `openAppraisalCycle` snapshots the template and sets `period_start`/`period_end` for the cadence.
2. One appraisal generated per in-scope employee, with `manager_employee_id` + `final_reviewer_employee_id` resolved.
3. Cadence drives which attributes are in-scope for the cycle.
4. Scheduled job opens cycles, sends notifications, and closes on due date.
5. `computeRollups` aggregates weekly Contribution → monthly → quarterly → half-yearly → annual.
6. Higher-cadence scores are derived from roll-ups, never re-entered.
7. Closing a cycle computes scores and writes `appraisal_rollups`.
8. Re-running generation is idempotent (no duplicate appraisals per employee/cycle).
9. A later template edit does not change an open cycle (snapshot immutability).
10. All cycle transitions are audited.
**Tasks:**
- **Cycle open + appraisal generation — 6h** — `openAppraisalCycle` + `generateAppraisalsForCycle`; snapshot template, resolve manager/final-reviewer, idempotent per employee.
- **Roll-up engine — 6h** — `computeRollups(employeeId, period)` aggregating lower→higher cadence into `appraisal_rollups`; aggregation function configurable (OD-04).
- **Scheduling jobs — 5h** — Cron-driven open/notify/close per cadence using existing scheduling infra; notifications via `notifications` module.
- **Cycle status + close service — 4h** — Open/closed transitions, completion %, score computation on close.
- **Tests — 5h** — snapshot immutability · idempotent generation · weekly rolls into quarterly without re-rating · scheduled open/close · audited transitions. **(≈26h)**
**Test cases:** opening snapshots template · one appraisal per employee · re-run doesn't duplicate · weekly Contribution rolls up to quarterly without re-rating · template edit doesn't alter open cycle.

## PERF-6 · Appraisal workflow & continuous feedback
**SSOT:** `performance` §0A.1/§0A.11 / §3 status / §5 · **Points:** 8
**Description:** The Self → Manager → HR → Final Review → finalized state machine with stage-guarded field editing, plus the always-on `appraisal_feedback_events` timeline that can be shared at any time and is immediately visible to the appraisee (the no-surprise core).
**Acceptance Criteria:**
1. Status machine enforces `draft → self_submitted → manager_review → hr_review → final_review → finalized`.
2. `hr_review` exists only for cycles with an HR-bearing attribute (Alignment).
3. Self fields editable only at draft/self; manager fields at manager_review; HR fields at hr_review.
4. Only the named `final_reviewer_employee_id` can submit `final_review`; finalize blocked without `final_signoff_at`.
5. Out-of-order transitions → conflict.
6. `shareFeedback` works at any stage and writes an `appraisal_feedback_event`.
7. Shared feedback immediately notifies the appraisee via the notifications contract.
8. Finalize requires all required ratings present.
9. Every stage transition + feedback share is audited.
10. Editing a finalized appraisal → conflict.
**Tasks:**
- **State machine + guarded submit services — 7h** — `submitSelfAssessment`, `submitManagerReview`, `submitHrAssessment`, `submitFinalReview`, `finalizeAppraisal`; stage guards via `ForbiddenError`/`ConflictError`/`ValidationError`.
- **Feedback timeline service — 4h** — `shareFeedback(appraisalId, body)` writing `appraisal_feedback_events`, stage-independent, ordered by `shared_at`.
- **Notifications wiring — 3h** — On feedback share + each transition, emit notification/email via `notifications`/`email`, respecting `notification-preferences`.
- **Audit events — 2h** — Record self/manager/HR/final/finalize + feedback shares.
- **Tests — 5h** — order enforced · HR only when needed · only final reviewer signs off · finalize blocked pre-signoff · feedback any-time + notifies · finalized is immutable. **(≈21h)**
**Test cases:** stage order enforced · HR stage only with Alignment · non-final-reviewer sign-off → forbidden · finalize before sign-off → conflict · shared feedback visible to appraisee + triggers notification · edit finalized → conflict.

---

# EPIC PERF-CON — Contribution (Scrum)

## PERF-7 · Scrum evidence import & task→area filing
**SSOT:** `performance-contribution` §3/§5/§6 · **Points:** 8
**Description:** Pull the appraisee's Scrum work for the cycle window into draft action items (action/date/hours/outcome-seed/evidence), auto-file via `area_mappings`, and route unmatched tasks to an Unassigned tray for manual drag — one task → one area, idempotent.
**Acceptance Criteria:**
1. `importScrumEvidence` reads `scrum_time_logs` where `employee_id = appraisee AND log_date ∈ cycle window`.
2. Each task → one draft `appraisal_action` (action=title, date=log_date, hours=time_logged_hours, evidence=task link).
3. Resolution order: exact `label` → `project`/`epic` → `keyword` (suggest) → Unassigned.
4. One task files into exactly one area; a multi-mapping match goes to Unassigned.
5. Outcome is seeded from status + time-log note; impact text remains employee-authored.
6. Re-running import does not duplicate actions for the same `source_scrum_task_id`.
7. Assignee-only tasks (no time log) resolve via the assignee fallback.
8. Areas with no Scrum tasks accept manual action entry.
9. `fileActionToArea` lets the employee assign/refile and may propose a mapping (pending approval).
10. Cross-tenant Scrum read → 404.
**Tasks:**
- **Import service + grouping — 6h** — `importScrumEvidence`: query time-logs in window, group by task, draft one action each; assignee fallback.
- **Mapping resolver — 5h** — Apply `area_mappings` in priority order; multi-match/no-match → Unassigned tray.
- **Idempotency + refile — 4h** — Dedup on `source_scrum_task_id`; `fileActionToArea` + propose-mapping (pending admin approval).
- **Curation UI (ESS) — 6h** — Unassigned tray + drag-to-area, editable action/outcome impact, evidence deep links.
- **Tests — 5h** — drafts one action per task · no duplicates on re-run · label auto-files · multi-match → Unassigned · assignee fallback · manual area entry. **(≈26h)**
**Test cases:** one action per task in window · re-run no duplicates · labelled task auto-files · two mappings → Unassigned · no match → Unassigned · assignee-only resolves via fallback · cross-tenant → 404.

## PERF-8 · Contribution rating, activity panel & roll-up
**SSOT:** `performance-contribution` §2/§5/§6 + `performance` §6 · **Points:** 5
**Description:** Manager-side Contribution review — the read-only Scrum activity-signal panel (never feeds the rating), per-area rating with `score = rating × weightage`, and weekly Contribution roll-up into higher cadences.
**Acceptance Criteria:**
1. `getManagerActivitySignals` returns tasks touched, done vs in-progress, hours, on-time %, blocked count, story points.
2. Activity signals are read-only and never write the rating field.
3. Displayed numbers are rounded; raw hours de-emphasized vs on-time %/blocked.
4. `rateContributionArea` sets rating (1–5) and computes `score = rating × weightage`.
5. Area score is null until rated (not zero-with-error).
6. Contribution rolls up weekly → monthly → quarterly → half-yearly → annual.
7. Roll-ups are computed, never re-rated.
8. Rating is restricted to the appraisee's manager (PERF-2).
9. Rating + signal access are audited.
10. Cross-tenant access → 404.
**Tasks:**
- **Activity-signal aggregator — 5h** — Read-only Scrum aggregates with rounding; explicitly no write path to rating.
- **Area rating service — 4h** — `rateContributionArea`; compute score via the scoring engine; manager-gated.
- **Contribution roll-up wiring — 3h** — Feed weekly area/attribute scores into `computeRollups`.
- **Manager review UI — 5h** — Activity panel beside the rating input; per-area rating; running attribute score.
- **Tests — 4h** — signals read-only · score = rating×weightage · null-before-rated · weekly rolls up · only manager rates. **(≈21h)**
**Test cases:** activity panel never writes rating · area score = rating × weightage · unrated area score null · weekly rolls into quarterly · non-manager rating → forbidden.

---

# EPIC PERF-ATT — Subjective attributes

## PERF-9 · Teamwork & Enhancement (quarterly, carry-forward)
**SSOT:** `performance-attributes` §2/§4/§5 · **Points:** 5
**Description:** The two quarterly, employee+manager, rated subjective attributes — self/manager assessment, "What Next", per-area rating (`rating × weightage`), with carry-forward pre-fill from the prior cycle and Enhancement's department-editable areas.
**Acceptance Criteria:**
1. Teamwork & Enhancement render self, manager, what_next, rating fields.
2. Area score = rating × weightage; attribute score = weighted aggregate.
3. Cadence is quarterly; results roll up to half-yearly/annual.
4. `carryForwardSubjectiveFields` pre-fills self/manager/what_next from the prior cycle, editable, never auto-submitted.
5. Enhancement areas/weightages are department-editable via the template.
6. The Enhancement "Teamwork" area scores independently from the Teamwork attribute (OD-02).
7. No Scrum import for these attributes.
8. Self editable at self stage; manager fields at manager stage.
9. All submissions audited.
10. Cross-tenant access → 404.
**Tasks:**
- **Attribute result + area-response wiring — 5h** — Generic rated-attribute submit reused for Teamwork & Enhancement; score via engine.
- **Carry-forward service — 4h** — `carryForwardSubjectiveFields` pre-fill from prior cycle; editable, confirm-required.
- **UI (ESS + manager) — 5h** — Self/manager/what_next/rating per area; quarterly cadence; carry-forward indicator.
- **Tests — 4h** — score math · carry-forward editable not auto-submitted · dept-editable Enhancement · Teamwork-area independent · quarterly roll-up. **(≈18h)**
**Test cases:** area score = rating × weightage · carry-forward pre-fills + stays editable · Enhancement areas dept-editable · Enhancement "Teamwork" area scored separately from Teamwork attribute.

## PERF-10 · Alignment (+HR) & Empowerment (comment-only)
**SSOT:** `performance-attributes` §2/§4/§5 · **Points:** 5
**Description:** The half-yearly "big review" attributes — Alignment (employee+manager+HR, expectations from the values charter, mandatory HR stage) and Empowerment (comment-only dialogue, no rating/score, excluded from Final Score).
**Acceptance Criteria:**
1. Alignment renders self, manager, HR assessment, rating; expectations resolve from the values charter.
2. Alignment cannot finalize without an HR assessment when HR stage is enabled.
3. Missing values charter → setup-required state, not a zero score.
4. Empowerment renders comment-only (Appraisee/Manager comments + what_next); no weightage/rating/score columns.
5. Empowerment never contributes to attribute or Final Score totals.
6. Entering a rating on Empowerment → validation error.
7. Both attributes are half-yearly cadence.
8. Carry-forward applies to subjective fields.
9. HR assessment submission is audited.
10. Cross-tenant access → 404.
**Tasks:**
- **Alignment + HR-assessment flow — 5h** — `submitHrAssessment` writes `hr_assessment`/confirms rating; charter-backed expectations; finalize-blocked without HR assessment.
- **Empowerment comment-only mode — 4h** — Render/validate comment-only (suppress weightage/rating/score); exclude from scoring totals.
- **UI (ESS + manager + HR) — 5h** — Alignment three-party view; Empowerment dialogue view (no rating UI).
- **Tests — 4h** — HR required to finalize Alignment · missing charter → setup-required · Empowerment rating rejected · Empowerment excluded from Final Score. **(≈18h)**
**Test cases:** Alignment finalize blocked without HR assessment · expectations pull from charter · missing charter → setup-required · Empowerment rating → validation error · Empowerment excluded from Final Score.

---

# EPIC PERF-DSH — Dashboards & Final Score

## PERF-11 · Employee dashboard & feedback timeline
**SSOT:** `performance-dashboards` §5.1 · **Points:** 5
**Description:** The ESS performance dashboard — score trend, current band, open actions, the full shared-feedback timeline (no-surprise surface), and the aggregated growth plan.
**Acceptance Criteria:**
1. `getEmployeeDashboard` returns only the requesting employee's data.
2. Score trend renders Contribution score by week → current band.
3. Open actions list this week's Scrum tasks to curate + pending self-assessment.
4. Feedback timeline shows all shared `appraisal_feedback_events`, newest first.
5. Growth plan aggregates `what_next` + Empowerment career notes.
6. Numbers are rounded; scores match the spine roll-up (no independent recompute).
7. Read-only; writes route through owning contracts.
8. Current band uses `appraisal_score_bands`.
9. Requesting another employee's dashboard → forbidden.
10. Cross-tenant → 404.
**Tasks:**
- **Employee dashboard query — 5h** — `getEmployeeDashboard` assembling trend, band, open actions, timeline, growth plan from existing tables.
- **Dashboard UI (ESS) — 6h** — Trend chart, band card, open-actions, feedback timeline, growth plan per `07_DESIGN_SYSTEM`.
- **Tests — 4h** — own-only · timeline newest-first · scores match roll-up · forbidden for others · cross-tenant 404. **(≈15h)**
**Test cases:** returns own data only · feedback newest-first · dashboard scores equal roll-up engine · another employee → forbidden · cross-tenant → 404.

## PERF-12 · Manager dashboard & review queue
**SSOT:** `performance-dashboards` §5.2 · **Points:** 5
**Description:** The manager workspace — team heatmap, review queue (with the read-only Scrum activity panel), team trend, and nudges; plus access to the manager's own employee dashboard.
**Acceptance Criteria:**
1. `getManagerDashboard` returns self + direct reports only.
2. Team heatmap shows reports × attributes colored by band.
3. Review queue lists appraisals awaiting this manager's rating.
4. The activity panel in the queue is read-only and never feeds the rating.
5. Team trend aggregates team score with week/month/quarter toggle.
6. Nudges flag reports trending down or with no recent feedback shared.
7. Direct reports resolved via `employees.manager_employee_id`.
8. Numbers rounded; scores match the roll-up engine.
9. Requesting a non-report → forbidden.
10. Cross-tenant → 404.
**Tasks:**
- **Manager dashboard query — 5h** — Heatmap + queue + team trend + nudges; report scoping via manager relation.
- **Dashboard UI (workspace) — 6h** — Heatmap grid, review queue with activity panel, trend toggle, nudge cards.
- **Tests — 4h** — reports-only scope · queue correctness · activity read-only · nudges fire · non-report forbidden. **(≈15h)**
**Test cases:** self + reports only · queue shows pending ratings · activity panel never writes rating · nudge on down-trend/no-feedback · non-report → forbidden.

## PERF-13 · HR rollup dashboard & annual Final Score
**SSOT:** `performance-dashboards` §5.3 + `performance` §6 · **Points:** 5
**Description:** The HR/tenant-admin dashboard — org band distribution, cycle status board (incl. pending final sign-offs), fairness lens (ratings per manager), values pulse — and the year-end Final Score aggregation across scored attributes.
**Acceptance Criteria:**
1. `getHrDashboard` is tenant-scoped; department/office filters narrow but never cross tenant.
2. Org rollup shows tenant-wide band distribution.
3. Cycle status board shows open/closed, completion %, overdue reviews, pending final sign-offs.
4. Fairness lens aggregates ratings per manager with rounded values.
5. Values pulse shows half-yearly Alignment + Empowerment participation/themes.
6. Annual Final Score aggregates scored attributes by per-attribute weight; Empowerment excluded.
7. Final Score maps to the score band.
8. Scores match the spine engine (no independent recompute).
9. Requesting another tenant's rollup → 404.
10. Read-only surface.
**Tasks:**
- **HR dashboard query — 5h** — Org rollup, cycle status, fairness lens, values pulse; tenant + dept/office filters.
- **Annual Final Score aggregation — 4h** — Aggregate scored-attribute results by `attribute_weight`; exclude Empowerment; map to band.
- **Dashboard UI (workspace) — 6h** — Distribution, status board, fairness lens, values pulse.
- **Tests — 4h** — tenant-scoped · fairness rounded · final score weighting + Empowerment-excluded · band mapping · cross-tenant 404. **(≈19h)**
**Test cases:** tenant-scoped with dept filter · fairness lens rounded per manager · annual Final Score per-attribute-weighted, Empowerment excluded · maps to correct band · other tenant → 404.

---

# EPIC PERF-XC — Cross-cutting

## PERF-14 · Excel import/export (CREATE form)
**SSOT:** `performance` §1 (owns Excel import/export) + `06_DEV_STANDARDS` · **Points:** 5
**Description:** Ingest legacy CREATE `.xlsx` appraisals into the model and export finalized appraisals back to the CREATE layout, including the Employee Information mapping and (optionally, OD-03) the new Hours/Evidence columns.
**Acceptance Criteria:**
1. Import parses all 7 source sheets into template + instance records.
2. Employee Information fields map to `employees`/`appraisal_cycles`/`appraisals` (no new table).
3. Contribution rows import as areas + structured action items; the named placeholder column is dropped.
4. Empowerment imports as comments only (no score).
5. Score bands import from the Final Score legend.
6. Export reproduces the CREATE layout for a finalized appraisal.
7. Export optionally includes Hours/Evidence columns (OD-03 flag).
8. Import is idempotent and validates against the active template.
9. Import/export actions are audited.
10. Cross-tenant import/export → 404.
**Tasks:**
- **Import parser + mapping — 6h** — Parse the 7 sheets; map columns per `performance-contribution` §4 + Employee-Info mapping; drop placeholder col; validate vs template.
- **Export builder — 5h** — Render a finalized appraisal back to the CREATE `.xlsx` layout; OD-03 Hours/Evidence toggle.
- **Idempotency + audit — 3h** — Dedup imports; audit import/export.
- **Tests — 4h** — round-trip import→export · Employee-Info mapping · Empowerment no-score · placeholder dropped · cross-tenant 404. **(≈18h)**
**Test cases:** import maps 7 sheets · Employee Info resolves to existing records · Contribution → areas + actions · Empowerment imported comment-only · export reproduces CREATE layout · cross-tenant → 404.
