# SSOT - performance: subjective attributes (Alignment, Teamwork, Enhancement, Empowerment)
## Status: Draft

**Module:** `performance` (sub-SSOT — the four non-Scrum attributes)
**Project:** UJustGrow
**Source artifact:** `Karuyaki_CREATE_PMC-M_BGE...xlsx` — Alignment, Teamwork, Enhancement, Empowerment sheets
**Depends On:** `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_notifications.md`

## 1. Purpose
Defines the four subjective, non-Scrum attributes of the CREATE form. Unlike Contribution, these measure *who the person is and how they grow*, not delivered tasks, so they are pure human judgment with no Scrum import.

It owns:
- the area model and assessment fields for Alignment, Teamwork, Enhancement, Empowerment
- the tenant `values_charter` referenced by Alignment's organizational expectations
- the HR-assessment column behavior (Alignment only)
- the comment-only behavior and Final-Score exclusion (Empowerment only)
- carry-forward pre-fill of subjective fields across cycles

It does not own:
- Scrum evidence (these attributes have none) — see `performance-contribution`
- the generic appraisal/cycle/workflow machinery (`performance` spine)
- the score roll-up engine itself (`performance` spine §6)

## 2. Locked v1 Rules
- four attributes covered here: Alignment, Teamwork, Enhancement, Empowerment
- none of these integrate with Scrum; all fields are human-entered
- **Alignment**: areas weightage default 1; assessors = employee + manager + HR; cadence half-yearly; expectations come "from Organization" (the values charter), not the reporting manager; has no "What Next" column
- **Teamwork**: areas weightage default 5; assessors = employee + manager; cadence quarterly; expectations "from Reporting Manager"; has "What Next"
- **Enhancement**: areas weightage editable (varies, e.g. 5/3/5/5); assessors = employee + manager; cadence quarterly; expectations "from Reporting Manager"; has "What Next"; areas are department-customizable
- **Empowerment**: comment-only — no weightage, no rating, no score; excluded from Final Score; assessors = employee (appraisee) + manager; cadence half-yearly; fields are "Comments by Appraisee" + "Comments by Manager" + "What Next"
- area score (rated attributes only) = `rating × weightage`
- Alignment HR stage is mandatory for any cycle containing Alignment
- subjective fields carry forward from the prior cycle as editable pre-fill

## 3. Data Ownership
Uses spine tables (`performance` §3). Attribute-specific behavior is driven by `appraisal_attributes` config:

| Attribute | key | mode | scored | cadence | attribute fields used |
|-----------|-----|------|--------|---------|------------------------|
| Alignment | `alignment` | rated | true | halfyearly | self_assessment, manager_assessment, **hr_assessment**, rating, score |
| Teamwork | `teamwork` | rated | true | quarterly | self_assessment, manager_assessment, what_next, rating, score |
| Enhancement | `enhancement` | rated | true | quarterly | self_assessment, manager_assessment, what_next, rating, score |
| Empowerment | `empowerment` | comment_only | false | halfyearly | self_assessment (appraisee comments), manager_assessment (manager comments), what_next |

`visible_fields` (json on `appraisal_attributes`) toggles columns per attribute:
- Alignment → `{ orgExpectations, hrAssessment }`, no `whatNext`
- Teamwork → `{ whatNext }`
- Enhancement → `{ whatNext, deptEditableAreas }`
- Empowerment → `{ commentOnly }`, suppress weightage/rating/score

Minimum `values_charters` fields (tenant-level, referenced by Alignment areas):
- `id`, `tenant_id`, `mission`, `vision`, `culture`, `values`, `updated_at`

Default Alignment areas (from source): Mission & Vision, Organizational Culture, Organizational Values, Attitude and Behaviour.
Default Teamwork areas: Collaboration, Communication, Conflict Resolution, Leadership.
Default Enhancement areas (examples, dept-customizable): Technical Skills, Business Domain Expertise, Communication Skills, Teamwork.
Default Empowerment areas: Value Empowerment, Role Empowerment, Career Progression.

## 4. Interface Contracts
Reuses spine behaviors; attribute-specific notes:
- `submitSelfAssessment` — for Empowerment this writes "Comments by Appraisee"; for others writes the self-assessment narrative
- `submitManagerReview` — writes manager assessment (+ what_next where visible) + rating (rated attributes only)
- `submitHrAssessment` — required when the cycle includes Alignment; writes `hr_assessment` and may set/confirm the Alignment rating
- `upsertValuesCharter(input, ctx)` — tenant-level; Alignment area expectations reference it rather than copying text per template
- `carryForwardSubjectiveFields(appraisalId, ctx)` — pre-fills self/manager/hr/what_next from the prior cycle (editable)

Expected surfaces: same as spine (`/ess/performance`, `/app/performance`, `/app/settings/performance`). Empowerment renders as a comment dialogue (no rating UI).

## 5. Business Rules
- Empowerment must never contribute to attribute or Final Score totals; rendering must hide weightage/rating/score
- Alignment area expectations resolve from the tenant `values_charter`; a missing charter must surface a setup prompt, not a blank rating
- Alignment cannot be finalized without an HR assessment when HR stage is enabled
- Enhancement areas and weightages are department-customizable via the template editor; defaults are examples only
- carry-forward must pre-fill but never auto-submit; the assessor must confirm
- a rated attribute's score is the normalized weighted aggregate of its area scores (area = rating × weightage)
- the "Teamwork" Enhancement area must be scoped as *growth/development*, distinct from the Teamwork *attribute* (current behavior), to avoid double counting (OD-02)

## 6. Failure Cases
- entering a rating on an Empowerment area → not permitted (validation error)
- finalizing a cycle containing Alignment without HR assessment → validation error
- Alignment with no tenant values charter configured → setup-required state, not a silent zero
- cross-tenant access → not found
- editing finalized subjective fields → conflict

## 7. Audit Requirements
Audit events required for:
- HR assessment submitted (Alignment)
- values charter created / updated
- Enhancement areas/weightages changed (template edit)
- Empowerment comments shared

## 8. Tests Required
- Empowerment cannot receive a rating and is excluded from Final Score
- Empowerment renders without weightage/rating/score columns
- Alignment requires an HR assessment before finalize when HR stage is enabled
- Alignment area expectations resolve from the tenant values charter
- missing values charter yields a setup-required state, not a zero score
- Enhancement areas/weightages are editable per department and snapshot correctly on cycle open
- rated-attribute area score equals rating × weightage
- carry-forward pre-fills subjective fields and remains editable, never auto-submitted
- the Teamwork attribute and the Enhancement "Teamwork" area are scored independently

## 9. SSOT Rule
These attributes must remain Scrum-free human judgment. Preserve: Alignment's HR stage + values-charter reference, Empowerment's comment-only/Final-Score-exclusion, Enhancement's per-department editability, and carry-forward-as-editable-prefill. Rated area score is always rating × weightage.
