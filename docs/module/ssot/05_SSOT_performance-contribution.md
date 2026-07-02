# SSOT - performance: Contribution attribute
## Status: Draft

**Module:** `performance` (sub-SSOT — Contribution attribute + Scrum integration)
**Project:** UJustGrow
**Source artifact:** `Karuyaki_CREATE_PMC-M_BGE__APR26...xlsx` — Contribution sheet
**Depends On:** `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_scrum-task-management.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_notifications.md`

## 1. Purpose
Defines the Contribution attribute — the only Scrum-integrated, weekly-cadence attribute of the CREATE form. Contribution measures delivered work against an org milestone, using structured action items that auto-populate from Scrum.

It owns:
- the Contribution attribute's area model (milestone + areas + weightages + expectations)
- structured action items (action / date / hours / outcome / evidence) per area
- the Scrum import that seeds action items for an appraisal period
- the task→area mapping registry and unassigned-tray filing flow
- the read-only manager activity-signal panel

It does not own:
- Scrum tasks/stories/time logs (`scrum-task-management`) — read-only evidence source
- the generic appraisal/cycle/workflow machinery (`performance` spine)

## 2. Locked v1 Rules
- Contribution cadence = weekly; scores roll up to monthly/quarterly/half-yearly/annual
- a Contribution row = one Area (milestone + name + weightage + expectations) + a list of action items
- one Scrum task maps to one action item; one area holds many action items
- one task files into exactly one area; a task matching two mappings goes to the Unassigned tray
- Scrum auto-fills: action (task title), date (time-log date), hours (logged hours), evidence (task link)
- Scrum seeds outcome (status + time-log note); the employee writes the business-impact half
- self-assessment is a separate field from the action log; both are retained
- the Excel "Bhagesh"/named placeholder column is dropped
- area score = `rating × weightage`; rating is the manager's, 1–5
- the manager activity panel is read-only and never writes the rating

## 3. Data Ownership
Tables defined in the spine (`performance` §3); this attribute is the primary user of:
- `appraisal_areas` (with `milestone` populated)
- `appraisal_actions`
- `area_mappings`

Minimum `area_mappings` fields:
- `id`, `tenant_id`, `template_id`, `area_id`, `match_type` (`label` | `project` | `epic` | `keyword`), `match_value`, `approved` (bool)

Minimum `appraisal_actions` fields (recap):
- `id`, `tenant_id`, `area_response_id`, `action`, `action_date`, `hours`, `outcome`, `evidence_link`, `source_scrum_task_id` (nullable)

Scrum read sources (not owned):
- `scrum_time_logs` (`employee_id`, `log_date`, `hours`, `description`, `task_id`) — primary identity + period link
- `scrum_tasks` (`title`, `description`, `status`, `due_date`, `time_logged_hours`, `assignee_project_member_id`) — content + assignee fallback
- `scrum_stories.labels` (json) — `area:*` label source

## 4. Column → source map (Contribution sheet)
- A Milestone → template (area-level), read-only
- B Contribution Area → template
- C Weightage → template
- D Expectations from Reporting Manager → template
- E Action → Scrum `scrum_tasks.title` (employee may edit)
- (Hours) → Scrum `scrum_tasks.time_logged_hours` (new vs Excel)
- (Evidence) → Scrum task deep link (new vs Excel)
- F "Bhagesh" placeholder → dropped
- G Timeline → Scrum `scrum_time_logs.log_date`
- H Actual Realized Outcome → Scrum status/note seed + employee impact text
- I Self Assessment → employee
- J Supporting Documentation (self) → Scrum task link + manual upload
- K Manager Assessment → manager
- L Supporting Documentation (manager) → manager upload
- M What Next → manager
- N Rating (1–5) → manager (activity panel informs, never auto-fills)
- O Score → computed = rating × weightage

## 5. Interface Contracts
Required behaviors:
- `importScrumEvidence(appraisalId, ctx)` — pulls time-logs in the cycle window, groups by task, drafts one action item per task, auto-files via `area_mappings`, leaves unmatched in an Unassigned tray
- `fileActionToArea(actionId, areaId, ctx)` — employee assignment; may write back a suggested `area_mapping` (pending admin approval)
- `updateAction(actionId, input, ctx)` — edit action/outcome/impact
- `getManagerActivitySignals(appraisalId, ctx)` — read-only: tasks touched, done vs in-progress, hours, on-time %, blocked count, story points
- `rateContributionArea(areaResponseId, rating, ctx)` — manager rating; computes score

Import resolution order:
1. exact `label` match → file
2. `project` / `epic` match → file
3. `keyword` match → suggest (employee confirms)
4. no match → Unassigned tray (manual drag)

Identity link: primary `scrum_time_logs.employee_id`; fallback `scrum_tasks.assignee_project_member_id → project_member → employee_id`.

Period filter: `scrum_time_logs.log_date BETWEEN cycle.period_start AND cycle.period_end`.

Suggested `area:*` labels: `area:delivery`, `area:quality`, `area:collaboration`, `area:docs`, `area:support`, `area:improvement` (prefix `area:`, lowercase, one per task).

## 6. Business Rules
- the importer must never create duplicate action items for the same `source_scrum_task_id` within an appraisal
- a task matching more than one area mapping must land in the Unassigned tray, not be guessed
- employee corrections may propose a new `area_mapping`; mappings become active only when `approved` by an admin
- areas with no Scrum tasks (e.g. New Business, Discover Opportunities) must remain fully manual-entry
- outcome impact text is employee-authored; Scrum-seeded status text alone is not a complete outcome
- activity-signal aggregates must round displayed numbers; raw hours are de-emphasized vs on-time % and blocked count
- area score is null (not zero) until a rating is entered

## 7. Failure Cases
- importing for an employee with no Scrum activity → empty draft, all areas manual (not an error)
- task→area mapping conflict → Unassigned tray
- attempting to auto-fill a rating from Scrum → not permitted
- cross-tenant Scrum read → not found
- editing actions on a finalized appraisal → conflict

## 8. Audit Requirements
Audit events required for:
- Scrum evidence imported (count of actions drafted)
- action filed/refiled to an area
- area mapping proposed / approved
- Contribution area rated

## 9. Tests Required
- import drafts one action per Scrum task in the cycle window
- re-running import does not duplicate actions for the same source task
- a labelled task auto-files to the mapped area
- a task matching two mappings lands in Unassigned
- a task with no match lands in Unassigned
- assignee-only task (no time log) resolves via the assignee fallback
- area score equals rating × weightage
- activity signals are read-only and never write the rating
- areas without Scrum tasks accept manual action entry
- employee outcome impact text is preserved separately from the Scrum-seeded status

## 10. SSOT Rule
Contribution code must keep Scrum as a read-only evidence feed, preserve one-task→one-action / one-area→many-actions structure, enforce one-area filing with Unassigned fallback, and compute area score as rating × weightage. Ratings are always human-entered.
