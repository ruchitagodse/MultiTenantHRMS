# SSOT - work-management Module
## Status: Approved for date-range, estimated-time, bucket-transition, employee-owned time logs, time-log edit window, filtering, and client revalidation behavior

**Module:** `work-management`  
**Primary UI:** `/ess/work-management`, `/ess/work-management/team`, `/app/work-management`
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
- `totalTimeLoggedMinutes` is the sum of all time-log entries for the task when no employee-specific view is active
- employee-specific totals sum only entries whose `WorkTimeLog.employeeId` matches the selected employee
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
- Existing task visibility, status, review, and archive permissions remain unchanged.
- Each time log remains owned by the employee and membership that originally created it. Reassigning a task never transfers, rewrites, or attributes historical time to the new assignee.
- When tenant restriction is enabled, the original time-log owner may edit or delete that time log while it is within the captured tenant edit window. When restriction is disabled, the owner has no time-based edit/delete limit. The current task assignee may view historical logs and may create a new log for themselves, but may not edit or delete another employee's log.
- The tenant administrator configures under `Settings > Work Management > Time Log` whether employee time-log editing is restricted. When restricted, the edit window is an integer from `0` through `365` tenant-local calendar days. The default is restriction enabled with a `1` calendar-day window.
- The edit window is based on the original `createdAt` timestamp, interpreted using the tenant's configured timezone. The work date (`logDate`) does not affect this deadline, and editing a time log never restarts the window. For example, with a one-day window, a log entered on 8 October remains editable throughout 9 October and becomes locked at the start of 10 October in the tenant timezone.
- Each time log captures the edit-window day value at creation. Changing the window affects newly created logs only; existing logs retain their captured window. Changing the restriction toggle applies immediately to existing and new logs: disabled bypasses the time window, while enabled enforces each log's captured window.
- New time-log creation is governed separately from the employee edit/delete window.
- Archived tasks and their time logs are excluded from work-management views and totals. Because archived tasks are no longer shown, their time logs cannot be edited or deleted from work management.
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
- time-log history shows the employee who created each entry
- tenant settings expose a Work Management > Time Log tab with restriction enabled/disabled and the employee edit window
- locked employee actions are represented by server-resolved time-log permissions; the client must not calculate editability as an authorization rule
- task details may show all time-log history, but employee summaries and activity rings must use the original time-log employee
- tenant and manager task tables show Current assignee separately from Logged by; when historical logs belong to a previous assignee, the row identifies the task as reassigned and keeps each employee's time separate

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

### 6.1 Employee and time-log filtering

- Work log date mode uses the selected date range to filter time-log entries. Its Employee filter means **Logged by employee**, so tasks remain eligible when the selected employee logged time before or after reassignment to another employee.
- Task active date mode uses the selected date range to filter a task's planned Start/End date. Its Employee filter means **Assigned employee**, so all tasks assigned to the selected employee remain visible even when they have no time log.
- In Task active date mode, the displayed Time Logged value for a selected employee counts only that current assignee's own logs; historical logs created by another employee are not included in the assignee's total.
- With no employee selected, task totals include all time-log entries attached to the task that match the active date criteria.
- The manager team view uses the same filtering and calculation rules as the tenant work-management view, but its employee scope is limited to the manager's active direct reports. Project membership of the manager is not a visibility boundary: the view includes every active project in which a direct report is a member, has an assigned task, or owns a time log, and those projects are available in the project filter.
- Activity Rings always calculate each employee's hours from that employee's original time-log entries, never from the current task assignee.
- Expanded Activity Ring task cards and employee-level task metrics must use the same employee-specific log set as the ring. They must not display an all-employee task total under an employee card; full all-employee totals belong only in task details or explicitly task-total-labelled surfaces.
- Activity Ring employee cards are limited to the employees returned in the current view scope. A time log remains attributed to its original employee even when that employee is no longer the current task assignee or project member; the full historical entry remains available in task details when the task is visible.
- Employee-specific filtering is applied in both the frontend and backend; client filters are not authorization controls.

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

For the configurable Time Log policy:

- add a non-null `edit_window_days` snapshot field to `WorkTimeLog`, defaulting existing and new records to `1`
- add the tenant-level Time Log settings with restriction enabled by default and a default `1` edit-window day
- existing time logs retain a one-day window after migration; later edit-window changes affect newly created logs only, while the restriction toggle applies immediately to all logs
- no existing time log ownership, `createdAt`, `logDate`, totals, or activity history is rewritten by the migration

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
- reassignment preserves historical time-log employee ownership
- original logger, current assignee, and tenant-admin time-log edit/delete permissions
- tenant-configured employee edit window from `0` through `365` calendar days
- time-log edit-window policy snapshot at creation
- restriction enabled/disabled behavior
- Work log mode filters by logged-by employee and inclusive log-date range
- Task active date mode filters by assigned employee while calculating only that assignee's logged time
- Activity Ring totals remain employee-specific after task reassignment
- expanded Activity Ring task cards do not display another employee's historical time under the current assignee
- checkbox All selection and filter clearing behavior
- recent-first task ordering and 10-item incremental scrolling
