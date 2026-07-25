# SSOT - work-management Module
## Status: Approved for date-range and client revalidation update

**Module:** `work-management`  
**Primary UI:** `/ess/work-management`  
**Primary data model:** `WorkTask`, `WorkTimeLog`, `WorkActivityEvent`  
**Related module:** `workspaces`

## 1. Purpose and boundary

Work Management owns employee-facing operational tasks, task assignment, task status, planned task dates, time logs, review flow, and task activity history.

It does not own employee identity, tenant membership, project/category master ownership, attendance, payroll timesheets, Scrum stories, or sprints.

## 2. Task date contract

Each task has two planned date concepts:

- `startDate`: optional planned start date
- `dueDate`: optional planned end date; the UI label is **End date**

The existing `dueDate` storage and API field remain canonical for backward compatibility. A full `endDate` field rename is not required for this update.

Date invariant:

- when both values exist, `startDate` must be on or before `dueDate`
- existing tasks may have `startDate = null`
- `completedAt` remains the actual completion timestamp and is not the planned end date
- due, overdue, upcoming, and end-date filtering use `dueDate`

The tenant timezone is the source of truth for date-only comparisons and display calculations.

## 3. Authorization and tenancy

- Every task remains tenant-scoped.
- Tenant and employee context comes from the verified server session, never the request body.
- Existing task visibility, assignment, status, review, archive, and time-log permissions remain unchanged.
- Date fields must not alter task visibility or mutation authorization.
- Cross-tenant task access continues to resolve as not found.

## 4. Interface contract

Create and update task inputs support:

- `startDate?: string | null`
- `dueDate?: string | null`

The service validates the date invariant and returns a validation error when the start date is after the end date.

Task summaries and details return both date values. Existing consumers that only understand `dueDate` remain compatible.

UI requirements:

- create/edit forms show **Start date** and **End date**
- task cards and task details show both values when present
- existing due/overdue status is based on End date (`dueDate`)
- date filters expose start-date and end-date ranges without changing the meaning of quick due/overdue filters

## 5. Workspace loading and revalidation

The ESS page uses server-rendered initial workspace data for fast first render, then maintains freshness on the client.

Required behavior:

1. Render immediately from `initialData`.
2. Refetch the workspace once after client hydration.
3. Refetch when the browser tab becomes visible again, with duplicate/concurrent requests suppressed.
4. Preserve active view, search, filters, selected task, and open detail state during workspace refresh.
5. Refresh selected task detail when it is open and workspace revalidation completes.
6. Existing mutation-triggered refreshes remain required after successful writes.

Workspace revalidation is targeted refetching; it is not a replacement for server authorization or the database source of truth. Realtime transport remains deferred.

## 6. Data migration

Add nullable `start_date` to `WorkTask`.

- No destructive rename of `due_date` is required.
- Existing tasks retain their current due dates and receive no inferred start date by default.
- A future approved backfill may use task creation date, but that is outside this update.

## 7. Verification requirements

Tests must cover:

- valid start/end date combinations
- rejection when start date is after end date
- existing tasks with no start date
- end-date due, overdue, and upcoming behavior
- start/end range filters
- initial hydration refetch
- visibility/focus revalidation
- duplicate refresh suppression
- selected task detail synchronization after refresh
