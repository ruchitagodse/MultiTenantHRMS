# Scrum Task Management Development Plan

## Status
Draft implementation plan aligned to:
- `docs/module/ssot/05_SSOT_scrum-task-management.md`
- `docs/scrum-task-management-prd.md`

This file is the working development plan for completing the missing Scrum v1 items after the initial foundation and ESS workspace slice.

## Current Baseline
Implemented today:
- Prisma schema for Scrum core entities
- tenant-scoped Scrum services
- shared `/api/v1/scrum/...` route family
- ESS routes for projects, overview, members, backlog, sprints, board, reports
- tenant governance overview shell under `/app/scrum`
- project creation
- member add
- story create and update
- sprint create, start, complete
- task create, status update, time logging
- partial notifications for assignment, blockers, sprint start, and member add

Not yet complete:
- full project settings lifecycle
- full member lifecycle
- backlog reorder/filter/estimate depth
- sprint reporting depth
- task detail/edit depth
- true tenant-admin governance workflows
- full audit and reporting contracts
- SSOT-grade test coverage

## Delivery Rule
Complete the remaining work in reviewable slices. Do not attempt to merge all remaining items in one uncontrolled pass.

Each slice must include:
- service implementation
- route implementation
- UI implementation
- authorization checks
- tests
- manual verification notes

## Slice 1: Project Settings And Member Lifecycle
Goal:
Finish the project and membership flows that are required before backlog/sprint work can be considered fully manageable.

### 1.1 Project settings
Implement:
- `GET /api/v1/scrum/projects/[projectId]/dashboard`
- `PATCH /api/v1/scrum/projects/[projectId]`
- `DELETE /api/v1/scrum/projects/[projectId]`
- ESS settings route: `/ess/projects/[projectId]/settings`

Service work:
- add `getScrumProject(projectId, ctx)`
- add `getScrumProjectDashboard(projectId, ctx)`
- add `updateScrumProject(projectId, input, ctx)`
- add `archiveScrumProject(projectId, input, ctx)`

UI work:
- project settings form for:
  - name
  - description
  - sprint duration
  - story point scale
  - definition of done
  - working days
  - default hours per day
- archive action with confirmation and audit reason

Rules:
- only `tenant_admin`, `product_owner`, or `scrum_master` may change project settings where allowed
- archive remains `tenant_admin` only in v1

### 1.2 Member lifecycle
Implement:
- `GET /api/v1/scrum/projects/[projectId]/members`
- `PATCH /api/v1/scrum/project-members/[memberId]`
- `DELETE /api/v1/scrum/project-members/[memberId]`

Service work:
- add `listScrumProjectMembers(projectId, ctx)`
- add `updateScrumProjectMember(memberId, input, ctx)`
- add `removeScrumProjectMember(memberId, input, ctx)`
- add `resolveScrumProjectAccess(projectId, ctx)`

UI work:
- ESS members screen:
  - edit role
  - edit allocation percent
  - edit hours per day
  - remove member
- preserve tenant-admin-only correction behavior in `/app`

Tests:
- member update respects project-role permissions
- removed/inactive member cannot receive new work
- cross-tenant member mutation returns not found

## Slice 2: Backlog Completion
Goal:
Make backlog management SSOT-complete for v1.

### 2.1 Epic management
Implement:
- `GET /api/v1/scrum/projects/[projectId]/epics`
- `PATCH /api/v1/scrum/epics/[epicId]`

UI work:
- epic create/list/edit
- epic selection from story form

### 2.2 Story management depth
Implement:
- `GET /api/v1/scrum/projects/[projectId]/stories`
- `POST /api/v1/scrum/projects/[projectId]/stories/reorder`
- `POST /api/v1/scrum/stories/[storyId]/estimate`
- `POST /api/v1/scrum/stories/[storyId]/remove-from-sprint`

Service work:
- add `listScrumBacklog(projectId, filters, ctx)`
- add `reorderScrumStories(projectId, input, ctx)`
- add `estimateScrumStory(storyId, input, ctx)`
- add `removeStoryFromSprint(storyId, ctx)`

UI work:
- backlog search
- backlog filters:
  - priority
  - status
  - story type
  - assignee
  - epic
- story reorder UI
- separate estimate/update actions where useful
- show and edit:
  - story type
  - epic
  - labels
  - assigned member

Tests:
- reorder persists stable order
- estimate obeys story point scale
- backlog filter/search returns only same-project stories

## Slice 3: Sprint Lifecycle And Reports
Goal:
Finish sprint management and core v1 Scrum reporting.

### 3.1 Sprint lifecycle depth
Implement:
- `GET /api/v1/scrum/projects/[projectId]/sprints`
- `PATCH /api/v1/scrum/sprints/[sprintId]`
- completion input for unfinished stories

Service work:
- add `updateScrumSprint(sprintId, input, ctx)`
- improve `completeScrumSprint(sprintId, input, ctx)` to support incomplete-story handling

UI work:
- sprint list with planned/active/completed states
- sprint edit flow
- sprint completion modal or form with explicit handling for unfinished stories

### 3.2 Sprint reports
Implement:
- `GET /api/v1/scrum/sprints/[sprintId]/burndown`
- `GET /api/v1/scrum/projects/[projectId]/velocity`
- sprint summary contract

Service work:
- add `getScrumBurndown(sprintId, input, ctx)`
- add `getScrumVelocity(projectId, input, ctx)`
- add `getScrumSprintSummary(sprintId, ctx)`

UI work:
- ESS reports page:
  - burndown chart data view
  - velocity summary
  - sprint summary
  - workload snapshot

Tests:
- only one active sprint per project
- completed sprint metrics are stable
- velocity uses completed sprints only
- burndown output matches remaining work changes

## Slice 4: Task Detail And Board Completion
Goal:
Complete the day-to-day execution experience.

### 4.1 Task detail page
Implement:
- real `/ess/projects/[projectId]/tasks/[taskId]`

UI work:
- full task detail view
- title, description, estimates, assignee, blocker state, story reference
- activity history
- time log list and add form

### 4.2 Task update depth
Implement:
- `PATCH /api/v1/scrum/tasks/[taskId]`
- `POST /api/v1/scrum/tasks/[taskId]/assign`
- `POST /api/v1/scrum/tasks/[taskId]/block`
- unblock flow

Service work:
- add `updateScrumTask(taskId, input, ctx)`
- add `assignScrumTask(taskId, input, ctx)`
- add `markScrumTaskBlocked(taskId, input, ctx)`
- add `clearScrumTaskBlocked(taskId, ctx)`
- add `listScrumTaskActivity(taskId, ctx)`

### 4.3 Board filters
Implement filters for:
- my tasks
- unassigned
- assignee
- priority
- blocked/unblocked
- due today
- overdue

Stretch within this slice:
- drag/drop persistence

Tests:
- assignee can update own task
- unauthorized user cannot update another member task
- blocked task requires blocker reason
- task filters return correct subsets

## Slice 5: Tenant Governance Completion
Goal:
Turn the tenant-admin Scrum routes into real governance screens instead of placeholders.

Implement distinct pages:
- `/app/scrum/projects`
- `/app/scrum/projects/[projectId]`
- `/app/scrum/projects/[projectId]/access`
- `/app/scrum/projects/[projectId]/audit`
- `/app/scrum/reports`
- `/app/scrum/settings`

### 5.1 Governance overview depth
Add:
- all-project visibility
- health summary
- active sprint overview
- blocker overview
- workload risk

### 5.2 Access correction
Add:
- replace product owner
- replace scrum master
- fix membership role
- remove inactive employee
- repair broken access

### 5.3 Audit view
Add:
- project activity timeline
- admin correction history
- archive reasons
- sensitive governance events

### 5.4 Tenant Scrum settings
Add:
- project creator policy
- governance defaults
- future-safe tenant-level Scrum settings

Tests:
- employee-only sessions cannot access `/app/scrum`
- tenant-admin sees all projects
- `/app` does not become the daily execution workspace

## Slice 6: Audit, Notifications, Capacity, And Hardening
Goal:
Close the SSOT correctness gaps and prepare for QA.

### 6.1 Audit completion
Add audited coverage for:
- project settings changed
- project archived
- member changed
- member removed
- story priority changed
- story removed from sprint
- task reassigned
- task unblocked
- time-log correction by another user
- sensitive report export

### 6.2 Notification completion
Add:
- sprint ending notifications
- non-blocking delivery guarantees across all supported Scrum notifications

### 6.3 Capacity correctness
Upgrade sprint capacity logic to use:
- tenant business dates
- tenant timezone
- holidays
- approved leave where available

### 6.4 Test completion
Add SSOT-grade tests for:
- tenant isolation
- permission boundaries
- project creation policy
- sprint lifecycle rules
- board/task rules
- reports
- governance panel boundaries
- notification failure non-rollback behavior

## Development Order
Recommended execution order:
1. Slice 1
2. Slice 2
3. Slice 3
4. Slice 4
5. Slice 5
6. Slice 6

## Acceptance Rule
Scrum v1 is not considered complete until:
- all Slice 1-6 items are implemented or explicitly deferred with SSOT approval
- ESS and `/app` panel boundaries match the SSOT
- required APIs exist
- required routes are real screens, not placeholder re-exports
- tests cover the critical rules listed in SSOT section 11
