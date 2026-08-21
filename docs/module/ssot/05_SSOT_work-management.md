# SSOT - work-management Module
## Status: Approved for date-range, estimated-time, bucket-transition, filtering, and client revalidation behavior

**Module:** `work-management`  
**Primary UI:** `/ess/work-management`, `/app/work-management`
**Primary data model:** `WorkTask`, `WorkTimeLog`, `WorkActivityEvent`  
**Related module:** `workspaces`

## 1. Purpose and boundary

Work Management owns employee-facing operational tasks, task assignment, task status, planned task dates, time logs, review flow, and task activity history.

It does not own employee identity, tenant membership, project/category master ownership, attendance, payroll timesheets, Scrum stories, or sprints.

## 2. Bucket contract

Bucket items use the existing `WorkTask` record; no separate bucket table is created.

- `taskType` distinguishes `normal` and `bucket` tasks.
- `bucketStatus` is either `pending` or `finalised` for bucket tasks.
- Bucket creation requires a project. Category/activity and assignee are optional.
- Bucket items are created from the same Add Task flow using the task-type toggle.
- Bucket items are shown in the dedicated Bucket view using the same task-list and task-detail UI.
- Bucket items remain visible in the Bucket view whether assigned or unassigned.
- Assignment preserves the task’s bucket origin through `originatedFromBucket`.
- A team member may change a bucket item between Pending and Finalised.
- A team member selecting Start Work must confirm the action. The item is assigned to that member, promoted to a normal active task, set to In Progress, marked Finalised, and receives today’s start date in the tenant timezone. It cannot return to the Bucket after this promotion.
- A project manager may view, edit, assign, and change the bucket status of managed-project bucket items.
- Assigning a bucket item to a member promotes it to a normal active task, marks it Finalised, and preserves its bucket origin.

### 2.1 Normal-task to bucket transition

Changing an existing normal task to a bucket item is a controlled lifecycle transition, not a free-form type edit:

- `pending` normal tasks may move to the Bucket.
- `in_progress` normal tasks may move to the Bucket only when the user provides a reason. The task is unassigned and reset to `pending`; existing activity and time logs are retained.
- `awaiting_review` tasks cannot move to the Bucket. They must be approved or returned for changes first.
- `completed`, `cancelled`, and `on_hold` tasks cannot move to the Bucket.
- Moving a task to the Bucket clears its assignee, sets `taskType = bucket`, sets `bucketStatus = finalised`, and records the type/status transition and reason in `WorkActivityEvent`.
- The server is the source of truth for these restrictions; client-side checks are only for immediate user feedback.

Bucket transition UI requirements:

- The edit task drawer shows a reason field when an in-progress task is changed to Bucket.
- Validation and conflict errors render inside the task drawer next to the form controls; errors are not shown only as a page-level message.
- When an error is rendered, the task drawer scrolls to its top so the message is immediately visible.
- Successful transitions refresh the task list and activity timeline.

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
- An active project member may create a task in a project they actively belong to. Project task creation does not grant project-management, membership-management, or category-management rights.
- When a task is created from a project context, any active member of that project may assign it to any active member of the same project; the creator does not need to be the project manager. Assignee options and server validation are limited to active members of that project, and employees outside the project cannot be assigned.
- Project managers retain project-management access and may assign project tasks to active members of their managed projects.
- Adding a project member also includes that employee's active line-manager chain as project members until the chain ends; these automatically included managers are not default task members.
- Project-creation member selections add project members only; they do not create default task-assignment settings.
- In ESS project creation, the logged-in line manager is an owner option, not a project-member checkbox option; selecting a direct report automatically adds the line manager through the reporting chain.
- Existing task visibility, status, review, archive, and time-log permissions remain unchanged.
- Date fields must not alter task visibility or mutation authorization.
- Bucket status changes are available to permitted project members, project managers, and tenant administrators according to the bucket rules above.
- Project managers retain edit and assignment access for bucket and team tasks within their managed projects.
- Reassigning a task may update the assignee and task status atomically; status transition validation continues to apply.
- Pausing a task requires a work date, time spent, pause reason, and optionally work-log notes. The status change and time log are saved atomically, with task activity events recording both the time entry and pause transition. Resuming returns the task to `in_progress`; the activity history remains available for audit.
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

Bucket UI requirements:

- bucket creation displays Pending and Finalised controls
- bucket creation hides Start date and End date inputs
- activity/category is optional for bucket items
- status changes and Start Work use confirmation popups where the action changes the task lifecycle

## 6. Filtering, ordering, and pagination

- Project, Category, and Status filters use checkbox multi-select controls.
- Each multi-select includes an All option; selecting All selects every option and clearing it clears every option.
- No filter option is selected by default unless the user explicitly chooses it.
- All tasks includes completed tasks when no status filter is selected.
- Today shows active tasks whose End date is today.
- Overdue shows active tasks whose End date is before today; completed and cancelled tasks are excluded.
- Hold is a dedicated task filter/KPI for tasks whose current status is `on_hold`.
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
- Bucket fields are part of the existing `WorkTask` model; no separate bucket table is required.
- Existing tasks default to `taskType = normal`; existing bucket fields default to their normal-task/null values.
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
- bucket creation with required project and optional category/assignee
- bucket Pending/Finalised changes by team members and managers
- Start Work assignment, promotion, confirmation, and automatic start date
- manager bucket view, edit, and assignment access
- normal-task to Bucket transition rules for pending, in-progress, awaiting-review, completed, cancelled, and on-hold tasks
- required in-progress transition reason, pending reset, assignee clearing, and activity-log metadata
- task drawer error placement and automatic scroll-to-top behavior
- Today, Overdue, and Today / Overdue count/list parity
- checkbox All selection and filter clearing behavior
- recent-first task ordering and 10-item incremental scrolling
