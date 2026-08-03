# SSOT - work-management Module
## Status: Approved for date-range, estimated-time, backlog, filtering, and client revalidation behavior

**Module:** `work-management`  
**Primary UI:** `/ess/work-management`, `/app/work-management`
**Primary data model:** `WorkTask`, `WorkTimeLog`, `WorkActivityEvent`  
**Related module:** `workspaces`

## 1. Purpose and boundary

Work Management owns employee-facing operational tasks, task assignment, task status, planned task dates, time logs, review flow, and task activity history.

It does not own employee identity, tenant membership, project/category master ownership, attendance, payroll timesheets, Scrum stories, or sprints.

## 2. Backlog contract

Backlog items use the existing `WorkTask` record; no separate backlog table is created.

- `taskType` distinguishes `normal` and `backlog` tasks.
- `backlogStatus` is either `pending` or `finalised` for backlog tasks.
- Backlog creation requires a project. Category/activity and assignee are optional.
- Backlog items are created from the same Add Task flow using the task-type toggle.
- Backlog items are shown in the dedicated Backlog view using the same task-list and task-detail UI.
- Backlog items remain visible in the Backlog view whether assigned or unassigned.
- Assignment preserves the task’s backlog origin through `originatedFromBacklog`.
- A team member may change a backlog item between Pending and Finalised.
- A team member selecting Start Work must confirm the action. The item is assigned to that member, promoted to a normal active task, set to In Progress, marked Finalised, and receives today’s start date in the tenant timezone. It cannot return to Backlog after this promotion.
- A project manager may view, edit, assign, and change the backlog status of managed-project backlog items.
- Assigning a backlog item to a member promotes it to a normal active task, marks it Finalised, and preserves its backlog origin.

## 3. Task date contract

Each task has two planned date concepts:

- `startDate`: optional planned start date
- `dueDate`: optional planned end date; the UI label is **End date**

The existing `dueDate` storage and API field remain canonical for backward compatibility. A full `endDate` field rename is not required for this update.

Date invariant:

- when both values exist, `startDate` must be on or before `dueDate`
- existing tasks may have `startDate = null`
- `completedAt` remains the actual completion timestamp and is not the planned end date
- due, overdue, upcoming, and end-date filtering use `dueDate`
- `estimatedMinutes` is an optional task effort estimate stored in minutes
- `totalTimeLoggedMinutes` is the sum of all time-log entries for the task
- `actualEndDate` is the date portion of the latest `WorkTimeLog.logDate`; it is the actual work end date and must not be confused with the planned End date

The tenant timezone is the source of truth for date-only comparisons and display calculations.

## 4. Authorization and tenancy

- Every task remains tenant-scoped.
- Tenant and employee context comes from the verified server session, never the request body.
- Existing task visibility, assignment, status, review, archive, and time-log permissions remain unchanged.
- Date fields must not alter task visibility or mutation authorization.
- Backlog status changes are available to permitted project members, project managers, and tenant administrators according to the backlog rules above.
- Project managers retain edit and assignment access for backlog and team tasks within their managed projects.
- Cross-tenant task access continues to resolve as not found.

## 5. Interface contract

Create and update task inputs support:

- `startDate?: string | null`
- `dueDate?: string | null`
- `estimatedMinutes?: number | null`; values must be positive whole minutes

The service validates the date invariant and returns a validation error when the start date is after the end date.

Task summaries and details return both date values. Existing consumers that only understand `dueDate` remain compatible.

UI requirements:

- create/edit forms show **Start date** and **End date**
- task cards and task details show both values when present
- existing due/overdue status is based on End date (`dueDate`)
- task cards and details show estimated time, total logged time, and estimate variance when an estimate exists
- completed-task and member task tables distinguish planned End date from actual end date derived from the latest time log
- date filters expose a Start date and End date range without changing the meaning of quick due/overdue filters
- End date remains disabled until Start date is selected; clearing Start date clears End date

Backlog UI requirements:

- backlog creation displays Pending and Finalised controls
- backlog creation hides Start date and End date inputs
- activity/category is optional for backlog items
- status changes and Start Work use confirmation popups where the action changes the task lifecycle

## 6. Filtering, ordering, and pagination

- Project, Category, and Status filters use checkbox multi-select controls.
- Each multi-select includes an All option; selecting All selects every option and clearing it clears every option.
- No filter option is selected by default unless the user explicitly chooses it.
- All tasks includes completed tasks when no status filter is selected.
- Today shows active tasks whose End date is today.
- Overdue shows active tasks whose End date is before today; completed and cancelled tasks are excluded.
- The Today / Overdue dashboard view includes active tasks due today, overdue active tasks, and active tasks whose Start date is today, including tasks without an End date.
- Date-only comparisons use the tenant timezone.
- In My Tasks, the Start date and End date filter form one inclusive scheduled-period range. A task is included when its planned period overlaps the selected range; a task with only one planned date uses that date as both bounds.
- The End date filter cannot be selected before Start date. The UI prompts the user to select Start date first.
- The task list is ordered by creation date descending, with the most recently created task first.
- The task queue initially renders 10 tasks and appends the next 10 as the user scrolls near the bottom. Changing the view or filters resets the queue to the first 10 tasks.
- Task descriptions are shortened in the list and shown in full when the task is opened.

## 7. Workspace loading and revalidation

The ESS page uses server-rendered initial workspace data for fast first render, then maintains freshness on the client.

Required behavior:

1. Render immediately from `initialData`.
2. Refetch the workspace once after client hydration.
3. Refetch when the browser tab becomes visible again, with duplicate/concurrent requests suppressed.
4. Preserve active view, search, filters, selected task, and open detail state during workspace refresh.
5. Refresh selected task detail when it is open and workspace revalidation completes.
6. Existing mutation-triggered refreshes remain required after successful writes.

Workspace revalidation is targeted refetching; it is not a replacement for server authorization or the database source of truth. Realtime transport remains deferred.

## 8. Data migration

Add nullable `start_date` and `estimated_minutes` to `WorkTask`.

- No destructive rename of `due_date` is required.
- Existing tasks retain their current due dates and receive no inferred start date by default.
- A future approved backfill may use task creation date, but that is outside this update.
- Backlog fields are part of the existing `WorkTask` model; no separate backlog table is required.
- Existing tasks default to `taskType = normal`; existing backlog fields default to their normal-task/null values.
- Existing tasks retain `estimated_minutes = null` and are displayed as Not estimated.

## 9. Verification requirements

Tests must cover:

- valid start/end date combinations
- rejection when start date is after end date
- existing tasks with no start date
- end-date due, overdue, and upcoming behavior
- start/end range filters
- My Tasks scheduled-period overlap filtering and Start-before-End filter dependency
- estimated time persistence, display, total logged comparison, and variance
- actual end date from the latest time-log date
- initial hydration refetch
- visibility/focus revalidation
- duplicate refresh suppression
- selected task detail synchronization after refresh
- backlog creation with required project and optional category/assignee
- backlog Pending/Finalised changes by team members and managers
- Start Work assignment, promotion, confirmation, and automatic start date
- manager backlog view, edit, and assignment access
- Today, Overdue, and Today / Overdue count/list parity
- checkbox All selection and filter clearing behavior
- recent-first task ordering and 10-item incremental scrolling
