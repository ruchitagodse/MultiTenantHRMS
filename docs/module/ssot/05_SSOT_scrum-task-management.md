# SSOT - scrum-task-management Module
## Status: Implemented; ceremonies and advanced integrations deferred

**Module:** `scrum-task-management`  
**Project:** UJustGrow  
**Source PRD:** `docs/scrum-task-management-prd.md`  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_work-schedules.md`, `module/ssot/05_SSOT_holidays.md`, `module/ssot/05_SSOT_leave.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `module/ssot/05_SSOT_reports.md`, `04_PRD.md`, `03_TECH_STACK.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
This module adds tenant-scoped Scrum project execution to UJustGrow so organizations can connect employee records, project membership, sprint work, capacity, and delivery reporting inside one HRMS platform.

It owns:
- Scrum project creation and configuration
- project membership and project-level Scrum roles
- product backlog, epics, stories, and story ordering
- sprint planning, sprint lifecycle, and sprint board state
- task creation, assignment, status movement, blockers, and estimates
- time logs against Scrum tasks
- story and task comments, activity history, and work-log summaries
- Scrum reporting data contracts for burndown, velocity, workload, and sprint summaries

It does not own:
- Firebase identity verification or app session issuance
- employee HR source records
- department, holiday, work-schedule, attendance, or leave source-of-truth data
- notification channel preference ownership
- performance review implementation
- payroll, timesheets, or billing
- external Git, CI/CD, Slack, Teams, or webhook integrations in v1

## 2. Locked Stack And Architecture Decisions
- This module follows the locked UJustGrow stack: Next.js App Router, TypeScript, Prisma, PostgreSQL, Redis, Firebase Auth, and REST route handlers.
- PostgreSQL is the durable source of truth for Scrum projects, membership, backlog, sprints, tasks, time logs, comments, attachments, and activity events. Ceremony records remain deferred.
- Redis may be used for cache, idempotency, rate limits, lightweight locks, and future job coordination.
- The PRD's generic stack options are normalized to the project SSOT: no Python/Java backend, no GraphQL in v1, and no non-Postgres primary store.
- APIs must use the existing project convention under `/api/v1/...`.
- Business writes flow through route handlers or server actions to services, then repositories.
- Client components may provide drag/drop and optimistic UI, but privileged writes remain server-owned.
- All tenant-owned Scrum tables must include `tenant_id`.
- `tenant_id` must come from verified server-side tenant/session context and never from the request body.
- Cross-tenant resource access returns `404`, not `403`.
- Realtime behavior in v1 may use targeted refetch or polling. Firebase realtime transport or WebSockets are future-compatible options, but neither may become the source of truth.

## 3. v1 Scope
v1 delivers a usable MVP for tenant teams:
- create, list, update, and archive Scrum projects
- configure sprint duration, story point scale, working days, default hours per day, and Definition of Done checklist
- add project members from tenant employees and memberships
- assign project roles: `product_owner`, `scrum_master`, `developer`, `qa`, `designer`
- create and manage epics
- create, estimate, prioritize, search, filter, and reorder stories
- create planned sprints and move stories from backlog into a sprint
- start and complete sprints
- view an active sprint board with default columns
- create tasks under stories
- assign tasks to project members
- move tasks through status columns
- mark tasks blocked with a blocker reason
- log time on tasks
- add story attachments and remove them with uploader-or-lead permissions
- add story and task comments, including editing a user's own comments
- show story/task activity history and work-log summaries inside the ESS workspace
- show project dashboard metrics: active sprint, story/task counts, blocker count, capacity vs commitment, burndown, and velocity
- show basic sprint reports: burndown, velocity, sprint summary, and workload snapshot
- send notifications for task assignment, supported comment mentions, blockers, and sprint start/end where the upstream notification module supports them

Deferred after v1:
- planning poker multi-user estimation
- fully customizable workflow columns beyond the default board status set
- attachment preview beyond basic upload/remove
- threaded comments and richer collaboration depth
- daily standup, sprint review, and retrospective full ceremony tools
- anonymous retrospective privacy controls
- scheduled report email delivery
- portfolio and cross-project resource allocation
- Git, CI/CD, Slack, Teams, and external webhook integrations
- import/migration tooling from Jira, Azure DevOps, or other tools
- performance-review integration
- timesheet/payroll integration

Accepted PRD-to-SSOT adjustments:
- PRD stack choices are normalized to the locked UJustGrow stack.
- PRD system admin maps to `platform_admin`, but platform admin does not operate tenant Scrum work.
- PRD HR manager oversight maps to tenant admin governance in `/app`.
- PRD engineering manager, product owner, scrum master, developer, QA, and designer work primarily through `/ess/projects` using project membership and project roles.
- PRD daily Scrum work is intentionally moved away from `/app` into `/ess`.
- PRD planning poker, scheduled exports, browser push, Git, CI/CD, webhooks, and portfolio views are deferred from v1 unless separately approved.

## 4. Roles And Authorization
System-level roles remain the existing UJustGrow roles:
- `platform_admin`
- `tenant_admin`
- `employee`

Project-level roles are scoped per project:
- `product_owner`
- `scrum_master`
- `developer`
- `qa`
- `designer`

Persona-to-role mapping:
- Scrum Master persona maps to project role `scrum_master`.
- Product Owner persona maps to project role `product_owner`.
- Software Engineer persona maps to project role `developer`.
- QA persona maps to project role `qa`.
- Designer persona maps to project role `designer`.
- Engineering Manager persona maps to reporting-manager capability plus project role permissions where assigned.
- HR Manager persona maps to tenant admin governance visibility, not daily Scrum execution.

Authorization rules:
- `platform_admin` does not manage tenant Scrum work inside tenant workspaces unless using an explicit platform support flow approved later.
- `tenant_admin` may view all Scrum projects in the tenant for governance, oversight, access correction, archival, and admin-correction purposes.
- an `employee` may access only projects where they are an active project member.
- project membership must reference same-tenant employee and membership records where available.
- a project member may hold more than one project role only if explicitly represented by the data model.
- Scrum project permissions are additive to tenant membership; a Firebase-authenticated user without valid tenant membership gets no access.
- Product owners own backlog content, story definition, estimation, prioritization, and readiness.
- Scrum masters manage sprint lifecycle, ceremonies, blockers, board flow, and team metrics.
- Active project members may move ready stories into or out of sprint scope during sprint planning and commitment flows.
- Developers, QA, and designers may view assigned project boards, create/update allowed tasks, log time, comment where enabled, and update their own assigned work.
- Updating another member's task requires `tenant_admin`, `product_owner`, or `scrum_master`.
- Project settings changes require `tenant_admin`, `product_owner`, or `scrum_master` depending on the setting category.
- Project archive requires `tenant_admin` in v1 unless a later SSOT approves project-owner archival.

## 4A. Workspace And Panel Ownership
UJustGrow has one tenant URL with separate tenant-admin and employee self-service workspaces. Scrum implementation must preserve that split.

Platform admin:
- creates and manages tenants outside tenant workspaces
- provisions the first tenant admin
- does not manage tenant Scrum projects, sprints, stories, tasks, or project members
- may control future module availability or licensing only if that commercial scope is approved

Tenant admin panel is `/app`.

Tenant admin panel owns tenant-level governance and oversight:
- tenant-wide project visibility
- module settings and tenant-level Scrum policies
- control over who may create projects and manage projects
- tenant-wide project health overview
- active sprint and blocker overview across projects
- cross-project workload and capacity overview
- access issue correction when normal project roles cannot fix the issue
- project owner, product owner, or scrum master replacement when people leave or access breaks
- removal of inactive, terminated, disabled, or incorrect employees from project memberships
- project archival for completed, abandoned, duplicate, or mistakenly created projects
- audited admin corrections for exceptional mistakes
- sensitive tenant-level reports and exports
- audit log review for sensitive Scrum actions

Tenant admin panel does not normally own daily Scrum execution:
- writing normal user stories
- prioritizing a team's backlog
- planning every sprint
- moving daily tasks
- logging employee time
- running standups or retrospectives
- managing ordinary blockers

ESS panel is `/ess`.

ESS panel is the primary Scrum workspace for managers, product owners, scrum masters, and employees.

ESS panel owns day-to-day Scrum work:
- assigned project list for the current employee
- project overview for projects where the employee is an active member
- project creation where tenant policy allows managers or project leads to create projects
- project member assignment where the current project role permits it
- Scrum role assignment where the current project role permits it
- backlog management for product owners
- epic and story creation/editing/prioritization for product owners
- sprint planning scope commitment for active project members
- sprint creation, update, start, and completion for scrum masters and tenant admins
- active sprint board for accessible projects
- "my tasks" and assigned work views
- task status updates for allowed tasks
- time logging for own work
- blocker updates where allowed by project role
- project reports visible according to project role
- future standup, comment, mention, and retrospective participation flows

Shared rules:
- `/app/scrum/...` must never be the default workspace for ordinary employee execution.
- `/ess/projects/...` must never expose tenant-admin-only project administration.
- tenant admins default to `/app`; employees default to `/ess`.
- an employee who is also a project product owner or scrum master still enters execution through `/ess`, unless they also have tenant-admin membership.
- a tenant admin who is also a project member may use `/ess/projects` for their own project role work, but tenant governance remains in `/app`.
- project-role capabilities are enforced inside the service layer, not by trusting which panel made the request.
- shared APIs may serve both panels, but every handler must resolve the session context and call service-level authorization.
- navigation must show Scrum entries only when the current user has the required tenant role, employee record, or active project membership.
- manager capability in ESS remains derived from employee reporting lines and is separate from Scrum project roles.
- project-role labels must not create new system roles in v1.

Panel route plan:

| Capability | Tenant Admin Panel `/app` | ESS Panel `/ess` |
|------------|---------------------------|------------------|
| Project list | all tenant projects visible for oversight | only projects where current employee is an active project member |
| Project create | tenant policy/admin override | allowed project creators based on tenant policy |
| Project archive | yes, audited | no in v1 unless later approved |
| Project settings | governance settings and admin override | day-to-day project settings where project role permits |
| Member assignment | access correction and emergency replacement | normal team management where project role permits |
| Scrum role assignment | access correction and emergency replacement | normal role management where project role permits |
| Backlog management | oversight only | primary backlog workspace for product owner |
| Sprint planning | oversight and admin correction | sprint-scope commitment by active project members; sprint lifecycle by scrum master |
| Sprint board | oversight and correction | daily execution board |
| Task creation | admin correction or oversight only | primary task creation where project role permits |
| Task status update | admin correction only | own assigned task by default; broader only for project role |
| Time logging | correction/admin view | own time logging |
| Reports | tenant-wide and sensitive reports | project-role reports and personal summaries |
| Ceremonies | governance visibility and archive | facilitation and participation |

## 5. Data Ownership

Primary tables:
- `scrum_projects`
- `scrum_project_members`
- `scrum_epics`
- `scrum_sprints`
- `scrum_stories`
- `scrum_tasks`
- `scrum_task_links`
- `scrum_time_logs`
- `scrum_comments`
- `scrum_ceremony_entries` once ceremony support is enabled
- `scrum_activity_events`

Minimum `scrum_projects` fields:
- `id`
- `tenant_id`
- `project_key`
- `name`
- `description`
- `status`
- `sprint_duration_weeks`
- `story_point_scale`
- `definition_of_done`
- `working_days`
- `default_hours_per_day`
- `created_by_membership_id`
- `created_at`
- `updated_at`
- `archived_at`

Project status values:
- `active`
- `on_hold`
- `completed`
- `archived`

Story point scale values:
- `fibonacci`
- `linear`

Minimum `scrum_project_members` fields:
- `id`
- `tenant_id`
- `project_id`
- `membership_id`
- `employee_id`
- `role`
- `allocation_percent`
- `hours_per_day`
- `status`
- `joined_at`
- `removed_at`

Project member status values:
- `active`
- `inactive`
- `removed`

Minimum `scrum_epics` fields:
- `id`
- `tenant_id`
- `project_id`
- `name`
- `description`
- `start_date`
- `target_date`
- `status`
- `sort_order`
- `created_at`
- `updated_at`

Epic status values:
- `planning`
- `in_progress`
- `completed`
- `archived`

Minimum `scrum_sprints` fields:
- `id`
- `tenant_id`
- `project_id`
- `sprint_number`
- `name`
- `goal`
- `start_date`
- `end_date`
- `status`
- `capacity_hours`
- `committed_points`
- `completed_points`
- `started_at`
- `completed_at`
- `created_at`
- `updated_at`

Sprint status values:
- `planned`
- `active`
- `completed`
- `cancelled`

Minimum `scrum_stories` fields:
- `id`
- `tenant_id`
- `project_id`
- `epic_id`
- `sprint_id`
- `story_key`
- `title`
- `description`
- `story_type`
- `priority`
- `story_points`
- `status`
- `acceptance_criteria`
- `labels`
- `sort_order`
- `assigned_project_member_id`
- `created_by_membership_id`
- `created_at`
- `updated_at`

Story type values:
- `user_story`
- `technical_story`
- `bug`
- `spike`

Story priority values:
- `critical`
- `high`
- `medium`
- `low`

Story status values:
- `backlog`
- `sprint_ready`
- `in_sprint`
- `done`
- `archived`

Minimum `scrum_tasks` fields:
- `id`
- `tenant_id`
- `project_id`
- `story_id`
- `parent_task_id`
- `task_key`
- `title`
- `description`
- `task_type`
- `status`
- `assignee_project_member_id`
- `original_estimate_hours`
- `remaining_estimate_hours`
- `time_logged_hours`
- `priority`
- `due_date`
- `is_blocked`
- `blocker_description`
- `created_by_membership_id`
- `created_at`
- `updated_at`

Task hierarchy rule:
- v1 supports parent tasks and subtasks up to 2 levels deep.
- task hierarchy must remain within one tenant, project, and story.
- circular task links are invalid.

Task type values:
- `development`
- `testing`
- `design`
- `documentation`
- `devops`

Default task status values:
- `to_do`
- `in_progress`
- `in_review`
- `done`
- `blocked`

Minimum `scrum_time_logs` fields:
- `id`
- `tenant_id`
- `project_id`
- `task_id`
- `project_member_id`
- `membership_id`
- `employee_id`
- `hours`
- `log_date`
- `description`
- `created_at`
- `updated_at`

Minimum `scrum_activity_events` fields:
- `id`
- `tenant_id`
- `project_id`
- `entity_type`
- `entity_id`
- `actor_membership_id`
- `event_type`
- `metadata`
- `created_at`

Activity metadata must support human-readable history in ESS, including:
- story board source context (`source`)
- prior and next status values (`fromStatus`, `toStatus`)
- board-column hint when visual board columns are more specific than persisted story status (`boardColumn`)
- file names for attachment add/remove events
- blocker reason and logged hours where applicable

Required indexes and uniqueness:
- unique `scrum_projects(tenant_id, project_key)`
- unique `scrum_project_members(tenant_id, project_id, membership_id)` where active
- unique `scrum_sprints(tenant_id, project_id, sprint_number)`
- unique `scrum_stories(tenant_id, story_key)`
- unique `scrum_tasks(tenant_id, task_key)`
- index `scrum_stories(tenant_id, project_id, sprint_id, status)`
- index `scrum_tasks(tenant_id, project_id, story_id, status)`
- index `scrum_tasks(tenant_id, assignee_project_member_id, status)`
- index `scrum_time_logs(tenant_id, project_id, task_id, log_date)`

## 6. Interface Contracts

Required project behaviors:
- `createScrumProject(input, ctx)`
- `listScrumProjects(filters, ctx)`
- `getScrumProject(projectId, ctx)`
- `updateScrumProject(projectId, input, ctx)`
- `archiveScrumProject(projectId, ctx)`
- `getScrumProjectDashboard(projectId, ctx)`

Required project member behaviors:
- `addScrumProjectMember(projectId, input, ctx)`
- `updateScrumProjectMember(memberId, input, ctx)`
- `removeScrumProjectMember(memberId, ctx)`
- `listScrumProjectMembers(projectId, ctx)`
- `resolveScrumProjectAccess(projectId, ctx)`

Required backlog behaviors:
- `createScrumEpic(projectId, input, ctx)`
- `updateScrumEpic(epicId, input, ctx)`
- `listScrumEpics(projectId, filters, ctx)`
- `createScrumStory(projectId, input, ctx)`
- `updateScrumStory(storyId, input, ctx)`
- `listScrumBacklog(projectId, filters, ctx)`
- `reorderScrumStories(projectId, input, ctx)`
- `estimateScrumStory(storyId, input, ctx)`
- `moveStoryToSprint(storyId, sprintId, ctx)`
- `removeStoryFromSprint(storyId, ctx)`

Backlog and sprint-scope authorization rules in v1:
- only `product_owner` or `tenant_admin` may create/edit/reorder/estimate backlog stories and epics
- any active project member or `tenant_admin` may move a ready story into or out of sprint scope during planning
- only `scrum_master` or `tenant_admin` may create/update/start/complete sprint records

Required sprint behaviors:
- `createScrumSprint(projectId, input, ctx)`
- `updateScrumSprint(sprintId, input, ctx)`
- `startScrumSprint(sprintId, ctx)`
- `completeScrumSprint(sprintId, input, ctx)`
- `getScrumSprintBoard(sprintId, filters, ctx)`
- `calculateScrumSprintCapacity(projectId, input, ctx)`
- `getScrumBurndown(sprintId, input, ctx)`
- `getScrumVelocity(projectId, input, ctx)`
- `getScrumSprintSummary(sprintId, ctx)`

Required task behaviors:
- `createScrumTask(storyId, input, ctx)`
- `updateScrumTask(taskId, input, ctx)`
- `updateScrumTaskStatus(taskId, input, ctx)`
- `assignScrumTask(taskId, input, ctx)`
- `markScrumTaskBlocked(taskId, input, ctx)`
- `clearScrumTaskBlocked(taskId, ctx)`
- `logScrumTaskTime(taskId, input, ctx)`
- `listScrumTaskActivity(taskId, ctx)`

Required board filters:
- my tasks
- unassigned
- specific assignee
- story type
- priority
- label
- blocked/unblocked
- due today
- overdue

Required task-card display fields:
- task key
- title
- parent story reference
- assignee display/avatar where available
- remaining estimate
- logged time
- priority indicator
- blocker flag
- comment count and comment activity where the project comment flow is enabled

Required notification integration behaviors:
- `notifyScrumTaskAssigned(event, ctx)`
- `notifyScrumTaskBlocked(event, ctx)`
- `notifyScrumMention(event, ctx)` once comments are enabled
- `notifyScrumSprintStarted(event, ctx)`
- `notifyScrumSprintEnding(event, ctx)`
- `notifyScrumCeremonyReminder(event, ctx)` once ceremony support is enabled

Required tenant admin governance UI surfaces:
- `/app/scrum`
- `/app/scrum/projects`
- `/app/scrum/projects/[projectId]`
- `/app/scrum/projects/[projectId]/access`
- `/app/scrum/projects/[projectId]/audit`
- `/app/scrum/reports`
- `/app/scrum/settings`

Required ESS project-member UI surfaces:
- `/ess/projects`
- `/ess/projects/new` when tenant policy allows the current user to create projects
- `/ess/projects/[projectId]` as the canonical project workspace route
- project workspace tabs (`overview`, `settings`, `members`, `backlog`, `sprints`, `board`, and task detail) are rendered as component-state views inside `/ess/projects/[projectId]`
- `/ess/projects/[projectId]/reports` as a dedicated reports workspace route that reuses the same shell pattern (header, left navigation, right content panel) while keeping report navigation separate from execution tabs
- legacy tab/task child routes may exist for compatibility and must redirect to `/ess/projects/[projectId]`:
  - `/ess/projects/[projectId]/settings`
  - `/ess/projects/[projectId]/members`
  - `/ess/projects/[projectId]/backlog`
  - `/ess/projects/[projectId]/sprints`
  - `/ess/projects/[projectId]/board`
  - `/ess/projects/[projectId]/tasks/[taskId]`

Required ESS reports workspace navigation:
- `Executive`
- `Sprint Health`
- `Burndown`
- `Velocity`
- `Predictability`
- `Capacity`
- `Workload`
- `Blockers`
- `Forecast`

Deferred ESS reports workspace navigation:
- `Burnup`
- `Scope Changes`
- `Cycle Time`
- `Lead Time`
- `Cumulative Flow`
- `Defects`

Required API surfaces are served by the implemented catch-all route `src/app/api/v1/scrum/[[...path]]/route.ts`, including project, member, epic, backlog, sprint, board, story, task, comment, time-log, governance, report, and attachment operations. The logical API paths below describe the supported resource contracts:
- `GET /api/v1/scrum/projects`
- `POST /api/v1/scrum/projects`
- `GET /api/v1/scrum/projects/[projectId]`
- `PATCH /api/v1/scrum/projects/[projectId]`
- `DELETE /api/v1/scrum/projects/[projectId]`
- `GET /api/v1/scrum/projects/[projectId]/dashboard`
- `GET /api/v1/scrum/projects/[projectId]/members`
- `POST /api/v1/scrum/projects/[projectId]/members`
- `PATCH /api/v1/scrum/project-members/[memberId]`
- `DELETE /api/v1/scrum/project-members/[memberId]`
- `GET /api/v1/scrum/projects/[projectId]/epics`
- `POST /api/v1/scrum/projects/[projectId]/epics`
- `PATCH /api/v1/scrum/epics/[epicId]`
- `GET /api/v1/scrum/projects/[projectId]/stories`
- `POST /api/v1/scrum/projects/[projectId]/stories`
- `PATCH /api/v1/scrum/stories/[storyId]`
- `POST /api/v1/scrum/projects/[projectId]/stories/reorder`
- `POST /api/v1/scrum/stories/[storyId]/estimate`
- `POST /api/v1/scrum/stories/[storyId]/move-to-sprint`
- `POST /api/v1/scrum/projects/[projectId]/sprints`
- `GET /api/v1/scrum/projects/[projectId]/sprints`
- `PATCH /api/v1/scrum/sprints/[sprintId]`
- `POST /api/v1/scrum/sprints/[sprintId]/start`
- `POST /api/v1/scrum/sprints/[sprintId]/complete`
- `GET /api/v1/scrum/sprints/[sprintId]/board`
- `GET /api/v1/scrum/sprints/[sprintId]/burndown`
- `GET /api/v1/scrum/projects/[projectId]/velocity`
- `GET /api/v1/scrum/projects/[projectId]/reports/executive`
- `GET /api/v1/scrum/projects/[projectId]/reports/sprint-health`
- `GET /api/v1/scrum/projects/[projectId]/reports/capacity`
- `GET /api/v1/scrum/projects/[projectId]/reports/workload`
- `GET /api/v1/scrum/projects/[projectId]/reports/blockers`
- `GET /api/v1/scrum/projects/[projectId]/reports/forecast`
- `POST /api/v1/scrum/stories/[storyId]/tasks`
- `PATCH /api/v1/scrum/tasks/[taskId]`
- `POST /api/v1/scrum/tasks/[taskId]/status`
- `POST /api/v1/scrum/tasks/[taskId]/assign`
- `POST /api/v1/scrum/tasks/[taskId]/block`
- `POST /api/v1/scrum/tasks/[taskId]/time-logs`

## 7. Business Rules
- Scrum project keys are unique within a tenant and must be 2-10 uppercase alphanumeric characters.
- Story keys are generated from the project key and a tenant/project-safe sequence.
- Task keys are generated from the parent story key and a per-story task sequence.
- Project name is required and limited to 100 characters.
- Story title is required and limited to 200 characters.
- Task title is required and limited to 150 characters.
- Sprint duration must be 1-4 weeks; default is 2 weeks.
- Only one active sprint is allowed per project in v1.
- Sprint start date must be on or before sprint end date.
- A sprint may start only when it has a goal, date range, and at least one committed story unless an explicit empty-sprint override is later approved.
- A completed sprint is immutable for core commitment metrics; corrections require explicit audit events.
- Incomplete stories at sprint completion return to backlog or move to a selected future sprint according to the completion input.
- Story and task status changes must record activity events.
- Story history shown in ESS must render action-oriented messages from activity metadata rather than raw event codes alone.
- Story readiness requires acceptance criteria, valid estimate, no unresolved blocking dependency, and required project fields.
- A story may be marked `done` only when all required Definition of Done checklist items are satisfied if DoD enforcement is enabled for the project.
- A task may be assigned only to an active project member.
- Time logs may be created only by the current project member for their own work unless `tenant_admin`, `product_owner`, or `scrum_master` correction authority is used.
- Time log hours must be greater than 0 and must not exceed 24 hours for one log entry.
- Remaining estimate must never go below 0.
- Marking a task `blocked` requires a blocker description.
- Moving a blocked task to a non-blocked active status must either clear or preserve blocker state through an explicit input.
- Project capacity is calculated from active project members, allocation percent, hours per day, working days, holidays, and approved leave/PTO where the upstream modules expose reliable data.
- Capacity calculation must use tenant business dates and tenant default timezone.
- Holidays reduce capacity according to holidays module rules.
- Approved leave reduces capacity according to leave module rules.
- Employee termination, inactive employment, or disabled membership must prevent future task assignment while preserving historical records.
- Individual performance metrics must respect privacy rules and must not expose sensitive employee comparisons to unrelated peers.
- Reports and exports are tenant-scoped and require audit logging when sensitive or individual-level data is exported.
- Notification side effects must not corrupt the primary Scrum write if notification delivery fails.

## 8. Reporting And Analytics Contracts
Required v1 metrics:
- project active sprint summary
- sprint progress by story points
- sprint progress by task count
- open blocker count
- backlog ready item count
- unestimated story count
- committed vs completed story points
- team capacity vs committed work
- burndown by day
- velocity for last 6 completed sprints
- workload by project member
- sprint predictability percent
- blocked-task ownership and blocker age snapshot
- release forecast based on remaining backlog points and recent completed velocity

Required ESS reports workspace outputs in v1:
- Executive dashboard with project health summary cards and quick links
- Sprint health report with goal, dates, committed points, completed points, remaining points, and blocker summary
- Burndown report with ideal vs actual remaining story points by day
- Velocity report with completed sprint history, committed points, completed points, and average velocity
- Predictability report with per-sprint predictability percentages and traffic-light thresholds
- Capacity report with per-member capacity, assigned remaining work, and utilization percent
- Workload report with per-member assigned task count, blocked task count, and remaining hours
- Blocker report with open blocked tasks, assignee, story reference, blocker reason, and age where derivable
- Forecast report with remaining backlog points, recent average completed velocity, and estimated remaining sprint count

Performance targets:
- common Scrum API writes should target sub-500ms p95 where practical.
- common Scrum reads should target sub-200ms p95 where practical.
- project dashboard should load in under 3 seconds for normal tenant data sizes.
- sprint board should load in under 2 seconds for roughly 100 active tasks.
- backlog filtering/search should target under 1 second for v1 tenant-scale data.
- drag/drop status updates must persist through the server API and give fast UI feedback.

Required report outputs:
- sprint summary report
- burndown chart data
- velocity chart data
- workload analysis table
- capacity analysis table
- blocker analysis table
- forecast summary payload

Rules:
- Reports must compute from canonical Scrum tables and upstream HRMS source tables.
- Derived values may be cached, but cached values must be safely invalidated after relevant writes.
- Reports workspace must remain read-oriented and must not mix backlog/sprint/task edit actions into report panels.
- Predictability in v1 uses `completed_points / committed_points * 100`.
- Capacity must use project working days, hours per day, allocation percent, and approved holiday/leave reductions where upstream data is available.
- Forecast must be advisory only and must disclose the underlying average-velocity basis in UI copy.
- Export formats are deferred unless a route and storage policy are explicitly approved.
- Scheduled report delivery is deferred until notifications and report export policies are finalized.

## 9. Failure Cases
- cross-tenant project access -> not found
- cross-tenant story/task/sprint access -> not found
- unauthorized project access -> forbidden
- project key duplicate -> conflict
- invalid project key format -> validation error
- invalid sprint date range -> validation error
- starting a sprint when another sprint is active -> conflict
- completing a non-active sprint -> conflict
- moving a story into a completed sprint -> conflict
- assigning a task to a non-member -> validation error
- assigning a task to inactive/removed project member -> conflict
- time log with invalid hours -> validation error
- deleting or archiving records required for history -> conflict or archive-only
- notification delivery failure -> non-blocking external service failure with observable logging
- stale board update version -> conflict when optimistic locking is enabled

## 10. Audit Requirements
Audit events required for:
- Scrum project created
- Scrum project settings changed
- Scrum project archived
- project member added, changed, or removed
- sprint created
- sprint started
- sprint completed
- story added to or removed from sprint
- story priority changed
- task assigned or reassigned
- task blocked or unblocked
- task status changed to done
- time log correction by someone other than the original logger
- sensitive Scrum report exported

Activity events required for project history:
- story created or updated
- story estimated
- story moved in backlog
- story status changed, including board-column context when applicable
- story moved into or out of sprint scope
- task created or updated
- task status changed
- story/task comment added or updated
- story attachment added or removed
- blocker changed
- time logged

## 11. Tests Required
- authorized ESS project creator can create a Scrum project with valid configuration
- tenant admin can create a Scrum project only as a tenant-policy/admin-override flow
- duplicate project key is rejected inside the same tenant
- same project key may exist in different tenants
- cross-tenant project access returns not found
- employee without project membership cannot access project board
- active project member can view assigned project
- product owner can prioritize backlog
- product owner can create, edit, reorder, and estimate backlog stories
- scrum master can create, start, and complete sprint
- active project member can move a story into sprint scope during planning
- active project member can remove a story from sprint scope during planning
- developer cannot change project settings
- task assignee can update own task status
- developer cannot update another member's task unless authorized
- story key and task key generation is unique and tenant-safe
- backlog list supports search, filters, and ordering
- reorder operation persists stable sort order
- story estimate obeys the configured story point scale
- sprint capacity excludes holidays
- sprint capacity excludes approved leave when leave data is available
- only one active sprint per project is allowed
- board groups tasks by default status columns
- drag/drop status update persists through server-owned API
- blocked task requires blocker description
- time log rejects zero, negative, and excessive hour values
- time log updates task totals consistently
- completing sprint calculates committed and completed points
- incomplete stories are moved according to completion input
- burndown output matches task/story remaining work changes
- velocity output uses completed sprints only
- workload report includes only same-tenant project members
- notification side effects are invoked for assignment and blocker events
- notification failures do not roll back the primary task update
- audit logs are attempted for required audited actions
- tenant admin sees Scrum governance navigation in `/app`
- employee project member sees assigned projects in `/ess`
- employee who is not a project member does not see unrelated projects in `/ess`
- `/ess/projects` exposes project settings and member assignment only when project role permits
- `/ess/projects` does not expose tenant-level reports, audit logs, or tenant-wide governance controls
- `/app/scrum` is not accessible to ordinary employee-only users
- `/app/scrum` does not expose daily backlog, sprint, task, or time-log work as the primary workflow
- project role permissions behave the same whether the request comes from `/app` or `/ess`

## 12. PRD Traceability

| PRD Area | Development Tracking Location |
|----------|-------------------------------|
| FR-1.1 Project creation and configuration | Sections 3, 4A, 5, 6, 7, 11 |
| FR-1.2 Project dashboard | Sections 3, 4A, 6, 8, 11 |
| FR-2.1 Product backlog | Sections 3, 4A, 5, 6, 7, 11 |
| FR-2.2 Backlog refinement and estimation | Sections 3, 5, 6, 7, 11, 13 |
| FR-3.1 Sprint planning | Sections 3, 4A, 5, 6, 7, 11 |
| FR-3.2 Sprint board | Sections 3, 4A, 5, 6, 7, 11 |
| FR-3.3 Scrum ceremonies | Sections 3, 4A, 5, 6, 12, 13 |
| FR-4.1 Task creation and breakdown | Sections 3, 4A, 5, 6, 7, 11 |
| FR-4.2 Task tracking, time logs, and collaboration | Sections 3, 4A, 5, 6, 7, 11, 13 |
| FR-5.1 Sprint reports | Sections 4A, 6, 8, 11 |
| FR-5.2 Team analytics | Sections 4A, 8, 11, 13 |
| FR-6.1 HRMS integration | Sections 1, 3, 5, 7, 8, 11 |
| FR-6.2 Notifications | Sections 1, 3, 6, 7, 9, 11, 13 |
| Security and permissions | Sections 2, 4, 4A, 7, 9, 10, 11 |
| UI/UX panel placement | Sections 4A, 6, 11 |
| Implementation phases | Section 13 |
| Open PRD decisions | Section 14 |

## 13. Development Phases

Phase 1 - MVP:
- shared foundation: Prisma schema, repositories, services, authorization helpers, route handlers, and tests
- tenant panel `/app`: governance dashboard, all-project visibility, tenant policy settings, access correction, admin override, and archive
- ESS panel `/ess`: project creation where tenant policy allows
- ESS panel `/ess`: project member management and Scrum role assignment where project role permits
- ESS panel `/ess`: backlog, epics, stories, estimates, and prioritization
- ESS panel `/ess`: sprint planning and sprint lifecycle
- ESS panel `/ess`: dedicated reports workspace at `/ess/projects/[projectId]/reports`
- ESS panel `/ess`: reports workspace with Executive, Sprint Health, Burndown, Velocity, Predictability, Capacity, Workload, Blockers, and Forecast reports
- ESS panel `/ess`: project list for current employee project memberships
- ESS panel `/ess`: active sprint board for accessible projects
- ESS panel `/ess`: task status movement for own or role-authorized tasks
- ESS panel `/ess`: own time logging
- shared notification events for task assignment, blockers, and sprint lifecycle where upstream notification support exists

Phase 2 - Collaboration:
- tenant panel `/app`: governance view for stale blockers, ceremony completion status, and retrospective archive access where authorized
- ESS panel `/ess`: ceremony setup and facilitation for scrum masters, plus comments, mentions, daily standup participation, blocker updates, and retrospective participation
- shared: attachments after storage validation is approved
- shared: email-capable notification events

Phase 3 - Analytics:
- tenant panel `/app`: tenant-wide portfolio health, cross-project workload risk, sensitive exports, and governance analytics
- ESS panel `/ess`: project burnup, scope-change report, cycle time, lead time, cumulative flow, and richer project-member-safe sprint summaries
- shared: individual metrics privacy controls

Phase 4 - Scale And Integrations:
- tenant panel `/app`: tenant-wide portfolio governance, project templates policy, import approval, and integration settings
- ESS panel `/ess`: project-level templates, multi-project working views, and project-lead resource planning where authorized
- ESS panel `/ess`: linked Git/PR visibility and personal project activity where authorized
- shared: Git integration, webhooks, and external API access

## 14. Open Decisions
- Which tenant policy controls project creation in v1: reporting managers only, tenant-selected employees, product-owner/scrum-master project roles after first assignment, or tenant admins by invitation.
- Whether time logging is mandatory before a task can be marked done.
- Whether retrospective entries are anonymous by default or attributed by default when that slice begins.
- Whether task workflow columns become fully customizable in v1 or remain default-only until Phase 2.
- Whether browser push notifications are in scope after notification preferences are implemented.
- Whether project comments and attachments require a separate storage/retention policy before release.
- Whether Scrum forecasting should use simple rolling average velocity or a weighted recent-velocity model.

## 14A. Reporting Workspace Engineering Rules
- The ESS reports workspace must not be implemented as one monolithic UI file.
- Each report view must live in its own component/module file.
- Shared report navigation, types, and helper functions must be extracted into dedicated files rather than duplicated across report components.
- Report data shaping should prefer service-layer contracts and shared helper utilities over ad hoc aggregation inside the page shell.
- Future nested routing for report subsections is allowed, but the initial implementation may use a dedicated reports shell with left-nav state as long as each report remains separately componentized.

## 15. SSOT Rule
Scrum task-management code must remain tenant-scoped, employee-aware, project-role-aware, and aligned with the locked UJustGrow stack. The PRD is the product input, but this SSOT is the development contract for implementation.
