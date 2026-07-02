# SSOT - performance Module (Program Overview)
## Status: Draft

**Module:** `performance` (program overview / family spine)
**Project:** UJustGrow
**Source artifact:** `Karuyaki_CREATE_PMC-M_BGE__APR26_20th to 25th APR.xlsx` (the CREATE appraisal form)
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_scrum-task-management.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `04_PRD.md`, `03_TECH_STACK.md`, `03B_CROSS_CUTTING.md`, `06_DEV_STANDARDS.md`

## 0. SSOT Family Index
This module is documented as a focused family. This file is the program spine; each sub-SSOT is the implementation contract for its area.

- `module/ssot/05_SSOT_performance.md` — this overview: philosophy, roles, cadence/roll-up engine, attribute taxonomy, workflow, scoring, dashboards, data-ownership map, phases, open decisions, tests.
- `module/ssot/05_SSOT_performance-contribution.md` — the Contribution attribute: structured action items, Scrum auto-fill, task→area mapping registry, weekly cadence.
- `module/ssot/05_SSOT_performance-attributes.md` — Alignment, Teamwork, Enhancement, Empowerment: subjective attributes, HR assessment, comment-only mode, values charter.
- `module/ssot/05_SSOT_performance-dashboards.md` — employee / manager+team / HR-tenant dashboards and portal surfaces.

## 0A. Invariants (apply to EVERY performance story)
Load-bearing rules. Every `PERF-*` story and PR must preserve all of them.

1. **Engagement-first, no-surprise.** Feedback is shared with the appraisee continuously and in real time; the formal appraisal is only a summary of feedback already given. Data exists to help the employee grow, never to ambush them. — §1
2. **Template vs instance are separate.** Templates are reusable config; appraisals are instances generated per employee per cycle. — §3
3. **Snapshot on cycle open.** Template structure (attributes/areas/weightages/expectations/score bands) is snapshotted onto the instance at generation; later template edits never mutate finalized appraisals. — §3 / §5
4. **Cadence belongs to the attribute, not the appraisal.** Contribution=weekly; Teamwork/Enhancement=quarterly; Alignment/Empowerment=half-yearly; everything aggregates annually. — §2
5. **Accumulate, don't re-rate.** Higher-cadence scores are computed roll-ups of lower-cadence ones, never fresh re-ratings. — §2 / §6
6. **Scrum is an evidence feed, not the scorer.** Scrum auto-fills factual fields and shows read-only activity signals; it NEVER computes or auto-fills a rating. — `performance-contribution` / §7
7. **Humans own judgment.** Self-assessment is the employee's; rating + manager assessment are the manager's; Alignment HR assessment is HR's. — §4
8. **Area score = Rating × Weightage; Final score weights scored attributes by per-attribute weight.** Empowerment is comment-only and excluded from the Final Score. — §6
9. **All data is tenant-scoped and audited.** `tenant_id` from server context; cross-tenant access → 404; sensitive actions audited; soft-delete only. — `03B` / §7
10. **ESS-primary, role-gated.** Employees see only their own data; managers see self + direct reports; HR/tenant-admin see the tenant; platform admin sees config/metrics only, never appraisal narratives. — §4 / `03B`
11. **Final Reviewer is a distinct sign-off.** An appraisal is `finalized` only after the named `final_reviewer_employee_id` signs off (`final_review` stage), separate from the manager and HR assessments. — §4 / §5

## 1. Purpose
This module adds tenant-scoped, continuous performance appraisal (the CREATE form) to UJustGrow. It is the **Grow** pillar of the platform's **Hire → Work → Grow → Exit** lifecycle.

Its design intent is engagement, not evaluation-by-ambush: small frequent feedback shared in real time, so the periodic appraisal is a no-surprise summary that drives growth and recognition.

It owns:
- reusable appraisal templates: attributes, areas, weightages, expectations, score bands
- per-attribute cadence configuration (weekly/monthly/quarterly/half-yearly/annual)
- the tenant values charter referenced by the Alignment attribute
- the Scrum→area mapping registry used to auto-file Contribution evidence
- appraisal cycles and per-employee appraisal instances (snapshotted from template)
- the Self → Manager → HR review workflow and stage transitions
- the continuous feedback timeline (`AppraisalFeedbackEvent`) shared with the appraisee
- score computation, period roll-ups, and the year-end Final Score
- employee / manager / HR performance dashboards
- Excel import/export of CREATE appraisals (legacy ingest + finalized export)

It does not own:
- the Scrum source-of-truth tasks, stories, or time logs (`scrum-task-management`) — performance reads these as evidence
- the canonical workforce record (`employees`) — performance references it
- notification channel-routing policy itself (`notification-preferences`)
- identity/session issuance (`auth-session`)
- compensation/payroll outcomes of a review (future payroll module) — performance may emit an event, but does not process pay

## 2. Locked v1 Rules
- the five CREATE attributes are: Contribution, Alignment, Teamwork, Enhancement, Empowerment
- Empowerment is comment-only: no weightage, no rating, no score; excluded from Final Score
- Contribution, Alignment, Teamwork, Enhancement are scored attributes
- cadence is a per-attribute setting; defaults: Contribution=weekly, Teamwork=quarterly, Enhancement=quarterly, Alignment=half-yearly, Empowerment=half-yearly
- weekly Contribution scores roll up: weekly → monthly → quarterly → half-yearly → annual
- the year-end Final Score aggregates only scored attributes, weighted by per-attribute weight
- area score = `rating × weightage`
- assessors per attribute: Contribution (employee + manager), Teamwork (employee + manager), Enhancement (employee + manager), Alignment (employee + manager + HR), Empowerment (employee + manager)
- only the Contribution attribute integrates with Scrum; all others are manual subjective judgment
- Scrum activity signals shown to a rater are read-only context and never auto-fill a rating
- feedback may be shared at any time, independent of workflow stage, and is immediately visible to the appraisee
- subjective fields carry forward from the previous cycle as editable pre-fill; "no change" is permitted
- score legend bands (Poor / Average / Good / Very Good / Excellent) are template-configurable; default thresholds per §3
- the Final Reviewer (named per appraisal) signs off in a dedicated `final_review` stage; only their sign-off transitions an appraisal to `finalized`

## 3. Data Ownership

Template layer (configured once, reused):
- `appraisal_templates`
- `appraisal_attributes`
- `appraisal_areas`
- `appraisal_score_bands`
- `area_mappings`
- `values_charters` (tenant-level Alignment expectations text)

Instance layer (per employee per cycle):
- `appraisal_cycles`
- `appraisals`
- `appraisal_attribute_results`
- `appraisal_area_responses`
- `appraisal_actions` (Contribution only; many per area)
- `appraisal_feedback_events`
- `appraisal_rollups`

Minimum `appraisal_templates` fields:
- `id`, `tenant_id`, `name`, `status`, `department_id` (nullable), `created_at`, `updated_at`

Minimum `appraisal_attributes` fields:
- `id`, `tenant_id`, `template_id`, `key`, `name`, `display_order`, `attribute_weight`, `mode` (`rated` | `comment_only`), `scored` (bool), `cadence` (`weekly`|`monthly`|`quarterly`|`halfyearly`|`annual`), `visible_fields` (json)

Minimum `appraisal_areas` fields:
- `id`, `tenant_id`, `attribute_id`, `name`, `weightage`, `expectations`, `milestone` (nullable)

Minimum `appraisal_score_bands` fields:
- `id`, `template_id`, `min_score`, `max_score`, `label`

Minimum `appraisal_cycles` fields:
- `id`, `tenant_id`, `name`, `cadence`, `period_start`, `period_end`, `template_snapshot` (json), `status`, `created_at`

Minimum `appraisals` fields:
- `id`, `tenant_id`, `cycle_id`, `employee_id`, `manager_employee_id`, `hr_reviewer_employee_id` (nullable), `final_reviewer_employee_id` (nullable), `status`, `final_score`, `final_rating`, `final_signoff_at` (nullable), `leave_days`, `created_at`, `updated_at`

### Employee Information sheet → data mapping
The source "Employee Information" sheet is not a new table; its fields resolve from existing records:
- Employee Name / Designation / Department → `employees` (`display_name`, `designation`, `department_id`)
- Supervisor / Reporting Manager → `appraisals.manager_employee_id` (from `employees.manager_employee_id`)
- Final Reviewer → `appraisals.final_reviewer_employee_id` (distinct final sign-off; see §0A.11 / workflow)
- Review Period → `appraisal_cycles` (`name`, `period_start`, `period_end`)
- No. of days on leave during review period → `appraisals.leave_days`

Minimum `appraisal_attribute_results` fields:
- `id`, `tenant_id`, `appraisal_id`, `attribute_key`, `attribute_snapshot` (json), `self_assessment`, `manager_assessment`, `hr_assessment` (nullable), `what_next` (nullable), `rating` (nullable), `score` (nullable)

Minimum `appraisal_area_responses` fields:
- `id`, `tenant_id`, `attribute_result_id`, `area_snapshot` (json), `rating` (nullable), `score` (nullable)

Minimum `appraisal_actions` fields:
- `id`, `tenant_id`, `area_response_id`, `action`, `action_date`, `hours`, `outcome`, `evidence_link`, `source_scrum_task_id` (nullable)

Minimum `appraisal_feedback_events` fields:
- `id`, `tenant_id`, `appraisal_id`, `author_employee_id`, `body`, `shared_at`

Minimum `appraisal_rollups` fields:
- `id`, `tenant_id`, `employee_id`, `period`, `attribute_key`, `aggregated_score`, `computed_at`

Supported `appraisals.status` values:
- `draft`, `self_submitted`, `manager_review`, `hr_review`, `final_review`, `finalized`
- `hr_review` is present only for cycles containing an HR-bearing attribute (Alignment); `final_review` is the final-reviewer sign-off stage before `finalized`

Default `appraisal_score_bands` (template-seeded, editable):
- 1.0–1.9 → Poor
- 2.0–2.9 → Average
- 3.0–3.9 → Good
- 4.0–4.5 → Very Good
- 4.6–5.0 → Excellent

## 4. Interface Contracts

Required behaviors (template/config):
- `listAppraisalTemplates(tenantId, ctx)`
- `upsertAppraisalTemplate(input, ctx)`
- `setTemplateAttributes(templateId, attributes, ctx)`
- `setAttributeAreas(attributeId, areas, ctx)`
- `setScoreBands(templateId, bands, ctx)`
- `upsertValuesCharter(input, ctx)`
- `listAreaMappings(templateId, ctx)` / `upsertAreaMapping(input, ctx)`

Required behaviors (cycle/instance):
- `openAppraisalCycle(input, ctx)` (snapshots template, generates appraisals for in-scope employees)
- `generateAppraisalsForCycle(cycleId, ctx)`
- `getEmployeeAppraisal(appraisalId, ctx)`
- `submitSelfAssessment(appraisalId, input, ctx)`
- `submitManagerReview(appraisalId, input, ctx)`
- `submitHrAssessment(appraisalId, input, ctx)` (Alignment-bearing cycles only)
- `submitFinalReview(appraisalId, input, ctx)` (final-reviewer sign-off; only the named `final_reviewer_employee_id`)
- `finalizeAppraisal(appraisalId, ctx)` (allowed only after final-reviewer sign-off)
- `shareFeedback(appraisalId, input, ctx)` (any time; notifies appraisee)
- `computeRollups(employeeId, period, ctx)`

Required behaviors (Scrum / Contribution): see `performance-contribution`.

Expected ESS surfaces:
- `/ess/performance` (own appraisals, self-assessment, feedback timeline, growth plan)

Expected tenant-workspace surfaces:
- `/app/performance` (manager review queue + team dashboard; HR org rollup)
- `/app/settings/performance` (templates, attributes, areas, cadence, score bands, mappings, values charter)

## 5. Business Rules
- a template must resolve a default even when no department-specific template exists
- opening a cycle must snapshot the template; later template edits must not alter open or finalized appraisals
- an appraisal is generated per in-scope employee with the correct `manager_employee_id` resolved from `employees`
- self band fields editable only while status = `self_submitted`-eligible (draft/self); manager band only at `manager_review`; HR band only at `hr_review`
- HR stage exists only when the cycle includes an attribute with an HR assessment column (Alignment)
- only the named `final_reviewer_employee_id` may submit the `final_review` sign-off; finalize is blocked until that sign-off is recorded with `final_signoff_at`
- area score must be computed as `rating × weightage`; never hardcoded
- attribute score is the normalized weighted aggregate of its area scores
- Final Score aggregates only `scored = true` attributes, weighted by `attribute_weight`; Empowerment is excluded
- higher-cadence scores must be derived from roll-ups of lower-cadence results, not re-entered
- subjective fields must offer carry-forward pre-fill from the prior cycle; the value remains editable
- feedback sharing is not gated by stage and must immediately notify the appraisee through the notifications contract
- Scrum activity signals presented to a rater are read-only and must not write into the rating field
- platform admin must not read individual appraisal narrative content (config + aggregate metrics only)

## 6. Failure Cases
- cross-tenant appraisal access → not found
- employee editing another employee's appraisal → forbidden
- manager rating an employee who is not their direct report → forbidden
- submitting a stage out of order → conflict
- a non-final-reviewer attempting the `final_review` sign-off → forbidden
- finalizing before the final-reviewer sign-off is recorded → conflict
- finalizing an appraisal with missing required ratings → validation error
- HR submission on a cycle with no HR-bearing attribute → validation error
- editing a finalized appraisal → conflict
- area score computed without a rating → score remains null, not zero-with-error

## 7. Audit Requirements
Audit events required for:
- appraisal cycle opened / closed
- self-assessment submitted
- manager review submitted
- HR assessment submitted
- final-reviewer sign-off submitted
- appraisal finalized
- feedback shared
- template / score-band / mapping changes

## 8. Tests Required
- opening a cycle snapshots the template and generates one appraisal per in-scope employee
- a later template edit does not change an already-open appraisal
- employee can submit self-assessment only for their own appraisal
- manager can rate only direct reports
- stage transitions enforce Self → Manager → HR → Final Review → finalized order
- HR stage is required only when the cycle includes an HR-bearing attribute
- only the named Final Reviewer can sign off; finalize is blocked without that sign-off
- the Employee Information fields resolve from `employees`/`appraisal_cycles`/`appraisals` (no separate table)
- default score bands seed as 1–1.9 Poor … 4.6–5 Excellent and remain editable
- area score equals rating × weightage
- Final Score weights scored attributes by per-attribute weight and excludes Empowerment
- weekly Contribution scores roll up into the quarterly aggregate without re-rating
- shared feedback is immediately visible to the appraisee and triggers a notification
- carry-forward pre-fills subjective fields from the prior cycle and remains editable
- Scrum activity signals never write the rating field
- platform admin cannot read appraisal narrative content

## 9. SSOT Rule
Performance code must preserve the engagement-first (no-surprise) model, the per-attribute cadence and roll-up rules, the snapshot-on-open guarantee, and the tenant/role scoping exactly as defined here. Scoring must follow area = rating × weightage and Final Score = per-attribute-weighted aggregate of scored attributes.

## 10. Open Decisions
- OD-01: whether HR stage may be enabled for attributes beyond Alignment — current: HR only where an HR column exists. (Final Reviewer is now a separate, always-on sign-off stage — RESOLVED, distinct from HR.)
- OD-02: "Teamwork" appears both as an attribute and as an Enhancement area — scope as current-behavior vs growth to avoid double counting.
- OD-03: whether to add Hours + Evidence as visible columns in the exported Excel (app captures them regardless).
- OD-04: rollup aggregation function for weekly→quarterly (average vs weighted-by-recency).

## 11. Delivery Phases
1. Schema + pure scoring functions (`performance-scoring.ts`) + tests. No UI.
2. Template + cycle admin (HR config).
3. Cycle generation + scheduling automation.
4. Contribution weekly flow (Scrum import → curate → rate → roll-up). Ship first.
5. Employee dashboard + feedback timeline.
6. Manager dashboard + review queue.
7. Quarterly attributes (Teamwork, Enhancement) with carry-forward.
8. Half-yearly attributes (Alignment + HR, Empowerment) + values charter.
9. HR/tenant rollup dashboard + annual Final Score.
10. Excel import/export.
