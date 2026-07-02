# SSOT - performance: dashboards & portal surfaces
## Status: Draft

**Module:** `performance` (sub-SSOT — role dashboards and portal surfaces)
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_performance.md`, `module/ssot/05_SSOT_performance-contribution.md`, `module/ssot/05_SSOT_employees.md`, `07_DESIGN_SYSTEM.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
Defines the read surfaces of the performance module: the employee, manager, and HR/tenant-admin dashboards, plus the platform-admin view. These present data owned elsewhere in the family; they create no new business data of their own.

It owns:
- the three role dashboards and their widgets
- the navigation surfaces under ESS and the tenant workspace
- the role-based visibility rules for performance data

It does not own:
- appraisal/score/feedback data (`performance` spine, `performance-contribution`, `performance-attributes`)
- scoring or roll-up computation (`performance` spine §6)

## 2. Locked v1 Rules
- three dashboards: employee (ESS), manager+team (workspace), HR/tenant-admin (workspace)
- all dashboards read from the same scored/roll-up data; no dashboard recomputes scores independently
- dashboards are read-only views; all writes go through spine/contribution/attributes contracts
- the feedback timeline is the primary "no-surprise" surface on the employee dashboard
- managers see themselves plus their direct reports only; HR/tenant-admin see the whole tenant
- platform admin sees adoption/config metrics only — never appraisal narrative content
- every displayed number is rounded; raw Scrum hours are de-emphasized vs on-time % and blocked count

## 3. Data Ownership
None. All widgets read existing tables:
- `appraisals`, `appraisal_attribute_results`, `appraisal_area_responses`, `appraisal_actions`
- `appraisal_feedback_events`, `appraisal_rollups`, `appraisal_cycles`, `appraisal_score_bands`
- `employees` (for org/team structure and manager resolution)

## 4. Interface Contracts (read queries)
- `getEmployeeDashboard(employeeId, ctx)` — own score trend, current band, open actions, feedback timeline, growth plan
- `getManagerDashboard(managerEmployeeId, ctx)` — team heatmap, review queue, team trend, nudges
- `getHrDashboard(tenantId, filters, ctx)` — org rollup, cycle status board, fairness lens, values pulse
- `getPlatformPerformanceMetrics(ctx)` — cross-tenant adoption/config metrics only (no narratives)

## 5. Dashboard definitions

### 5.1 Employee dashboard — `/ess/performance`
- score trend (Contribution score by week → current band)
- current band card (no-surprise framing)
- open actions (this week's Scrum tasks to curate; pending self-assessment)
- feedback timeline (every shared `appraisal_feedback_event`, newest first)
- growth plan (aggregated `what_next` + Empowerment career notes)

### 5.2 Manager dashboard — `/app/performance`
- team heatmap (direct reports × attributes, colored by band)
- review queue (appraisals awaiting this manager's rating, with the read-only Scrum activity panel)
- team trend (aggregate team score; week/month/quarter toggle)
- nudges (reports trending down; reports with no feedback shared recently)
- the manager's own employee dashboard (managers are appraised too)

### 5.3 HR / tenant-admin dashboard — `/app/performance` (HR scope) + `/app/settings/performance`
- org rollup (tenant-wide band distribution, sliceable by department/office)
- cycle status board (open/closed cycles, completion %, overdue reviews, pending final sign-offs)
- fairness lens (rating distribution per manager — detect leniency/harshness)
- values pulse (half-yearly Alignment + Empowerment participation and themes)
- template/mapping admin (attributes, areas, weights, per-attribute cadence, score bands, `area:*` mappings, values charter)

### 5.4 Platform-admin view
- per-tenant adoption: cycles run, completion rates, active templates
- configuration health only — no appraisal narrative or individual scores

## 6. Business Rules
- a dashboard must reflect the latest roll-up; it must not re-derive scores with different logic than the spine engine
- the employee feedback timeline must show all shared feedback events for that employee, ordered by `shared_at` desc
- manager scoping must resolve direct reports via `employees.manager_employee_id`; no cross-team leakage
- HR scope is tenant-wide; department/office filters narrow the view but never cross tenant
- the fairness lens aggregates ratings per manager and must round displayed values
- platform-admin queries must exclude narrative columns (self/manager/hr assessment, feedback bodies)

## 7. Failure Cases
- employee requesting another employee's dashboard → forbidden
- manager requesting a non-report's appraisal → forbidden
- HR requesting another tenant's rollup → not found
- platform admin requesting narrative content → forbidden / field-stripped

## 8. Audit Requirements
- dashboards are read surfaces; no audit events beyond standard read-access logging per `03B`
- any write triggered from a dashboard (e.g. share feedback, submit rating) is audited by the owning contract, not here

## 9. Tests Required
- employee dashboard returns only the requesting employee's data
- feedback timeline returns all shared events ordered newest-first
- manager dashboard returns self + direct reports only, no cross-team data
- HR dashboard is tenant-scoped; department filter narrows but never crosses tenant
- fairness lens groups ratings by manager with rounded values
- platform-admin metrics exclude all narrative fields
- dashboard scores match the spine roll-up engine (no independent recomputation)

## 10. SSOT Rule
Dashboards are read-only projections of data owned by the rest of the family. They must preserve role scoping (employee/own, manager/team, HR/tenant, platform/config-only), never recompute scores independently, and keep the feedback timeline as the central no-surprise surface.
