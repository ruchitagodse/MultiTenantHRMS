# SSOT - exit-cases Module
## Status: Implemented

**Module:** `exit-cases`  
**Depends On:** `05_SSOT_exit.md`, `05_SSOT_employees.md`

## 1. Purpose
Owns tenant-scoped Exit Case initiation, case facts, SOP planning, internal notes, and the final completion gate.

## 2. Case facts
An Exit Case records employee, exit type, event date, notice period, proposed and confirmed LWD, owner, status, SOP fields, and internal notes.

- Exit type choices: resignation, termination, absconding.
- The event-date label follows the type: Resignation date, Termination date, or Absconding date.
- Proposed LWD is manually entered. It may be calculated as a convenience only after a notice period is supplied; it is never silently defaulted.
- Early release is supported by entering an earlier proposed/confirmed LWD and recording the reason.
- Completion always requires a confirmed LWD.

## 3. SOP applicability
- Resignation: retention decision is required before proceeding. If retained, cancel the exit case; if declined, continue.
- Termination and absconding: retention is not applicable.
- Exit interview appointment, completion, and summary are shown and required only for resignation.
- Client fields are visible only when the client-relationship checkbox is selected.

## 4. Completion gate
`completeExitCase` rejects completion until all applicable lifecycle gates in `05_SSOT_exit.md` are met. The error returned to the UI must be plain-language and name only outstanding obligations.

## 5. Interfaces and audit
- case create/list/get/update;
- internal case note create;
- SOP save and communications;
- complete exit.

Audit events cover case initiation, case fact updates, SOP decisions, notes, communications, and completion.
