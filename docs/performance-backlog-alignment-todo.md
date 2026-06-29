# Performance Review Backlog Alignment Todo

Source of truth: `D:\projects\saashrms\docs\performance-backlog-new.md`

This sheet treats the backlog as ahead of development and tracks the remaining closure work through `PERF-N9`.

## Story status

### PERF-N1
- Status: aligned
- Notes: settings foundation, definition ownership, column definitions, computed-column validation, and tenant scoping are implemented.

### PERF-N2
- Status: aligned
- Notes: template create/list flow, owner-path gating, snapshot copy behavior, and action entry points are implemented.

### PERF-N3
- Status: aligned
- Notes: prepare grid, typed owner-fixed persistence, used-row logic, and prepare completion gate are implemented.

### PERF-N4
- Status: aligned
- Notes: assignment flow, active-employee validation, duplicate guard, and manager direct-report assignment filtering are implemented.

### PERF-N5
- Status: aligned in code
- Notes:
- Stored completion state is now modeled on the employee review header.
- Review list now reads stored completion state instead of deriving ad hoc in the list query.

### PERF-N6
- Status: aligned in code
- Notes:
- Review detail now returns a version token.
- Save now rejects stale writes with a typed `409` conflict.
- Completion state is refreshed on save and persisted on the review header.

### PERF-N6A
- Status: aligned in code
- Notes:
- Persisted workflow header fields now exist for `workflowStatus` and `currentStageRole`.
- Review stages are now modeled explicitly.
- Submit and send-back flows are implemented server-side.
- Off-turn editing is now blocked server-side.
- Owner review list now shows workflow status and current stage.
- Follow-up:
- Live actor-path browser verification remains the only closure item outside code.

### PERF-N7
- Status: aligned in code
- Notes:
- Period boundary derivation now uses the tenant timezone calendar.
- First-period anchor snapping now follows tenant-local dates instead of UTC midnight.
- Clone-forward still carries series lineage and prepared owner-fixed values as already implemented.

### PERF-N8
- Status: aligned in code
- Notes:
- Constant-time scheduler secret comparison is implemented.
- Lifecycle processing is bounded per run.
- Due evaluation now uses tenant-local date rollover instead of UTC midnight.

### PERF-N9
- Status: aligned in code
- Notes:
- `down_rows` final-score source handling is corrected.
- Focused service verification covers computed and final-score derivation behavior.

## Closure order

1. Add the missing employee review header contract from `PERF-N5` and `PERF-N6`:
- stored role completion state
- optimistic version token

2. Add the ordered workflow from `PERF-N6A`:
- workflow status
- current stage
- stage rows
- submit
- send-back
- list/detail surfacing

3. Finish live browser closure for `PERF-N6A` actor-path verification after schema rollout.

## Validation checklist

- Focused service tests for completion-state recompute, version conflict, workflow submit/send-back, cadence/date derivation, and lifecycle auth.
- `npm run typecheck`
- `npm run lint`
