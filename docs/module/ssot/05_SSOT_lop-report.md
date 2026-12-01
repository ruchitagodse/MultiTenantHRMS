# SSOT - lop-report Module
## Status: Delivery implemented; freshness handling and sent-content snapshots remain proposed

**Module:** `lop-report`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_attendance.md`, `module/ssot/05_SSOT_reports-attendance.md`, `module/ssot/05_SSOT_notifications.md`, `04_PRD.md`

## 1. Purpose
This module delivers a tenant's monthly loss-of-pay (LOP) report by email to reporting managers, either automatically on a daily job or manually by a tenant admin, and keeps a tenant-scoped record of what was sent.

It owns:
- building the per-manager LOP report for a month
- manual send to all eligible managers or to selected managers
- the daily scheduled send
- the per-manager delivery record
- Saved copies of the sent email content remain proposed

It does not own:
- the saved attendance report or its sync (`reports-attendance`)
- email template storage or the email provider call (`notifications` / email runtime)
- payroll LOP calculation

Implementation: `src/modules/lop-report/lop-report.service.ts`, `src/modules/email/emailjs-runtime.ts`, `src/modules/attendance/attendance-report-store.service.ts` (`getSavedRowsForLopReport`).  
APIs: `/api/tenant/attendance/lop-report`, `/api/internal/attendance/monthly-lop-report`.

## 2. Locked v1 Rules
Implemented:
- the report uses the saved attendance report when the month has one; a month approved for payroll uses payroll's stored copy; a month never saved uses the live calculation
- reports are grouped by reporting manager; one email per manager
- an employee is left out, with a warning, when they have no reporting manager, or the manager has no email or no active account
- sending never syncs the attendance report; the saved report is used as last synced
- manual send may go to all eligible managers or to a chosen list; each manual attempt uses a new idempotency key, so a resend always goes out
- the daily job runs at 01:00 UTC, uses each tenant's local date from `TenantSettings.defaultTimezone`, and sends the previous month's report on local days 1 to 3
- a scheduled row uses the key `scheduled:{tenant}:{month}:{manager}`, so the schedule never emails the same manager twice for one month
- a scheduled row that is `failed` is retried by the next run
- `sent` means the email provider accepted the request, not that it reached the inbox

Implemented scheduling and delivery behavior:
- one shared daily dispatcher stays; there is no schedule per tenant
- the dispatcher does cheap checks before building any report: automatic delivery on, local date inside the window, run not already finished
- each tenant is processed on its own; one tenant's failure never stops the others
- tenants are processed one after another, not in parallel; the email provider limit below makes parallel tenants pointless
- the email provider (EmailJS) accepts one email per request and limits the send request to 1 per second, so emails are sent one at a time, no faster than one per second across all tenants in a run
- a "too many requests" (429) answer from the provider is not a final failure: the email is retried after a short wait inside the same run, and only recorded as `failed` when the retries are used up
- the dispatcher has a time budget measured in emails as well as seconds, because sending is about one email per second; work left over is done by the next daily run inside the tenant's window
- each manager email uses one request from the tenant plan's monthly EmailJS allowance; the allowance is checked outside this module (see Open decisions)
- tenant setting: automatic delivery on or off, and a send day chosen from day 1 to day 27 or "End of the month"; days 28, 29, 30 and 31 are not offered as numbers, so a chosen day means the same date in every month, including February and leap years; "End of the month" means the last calendar day of whatever month it is (28, 29, 30 or 31)
- whatever send day is chosen, the report sent is always the previous month's report (for example a send day of 1, 4 or "End of the month" in November all send October's report)
- a failed or missed send is retried on the next daily runs for up to three calendar days after the send day, never past the end of the month, because after month end the target month would change; the retry window is fixed and is not tenant-configurable; for "End of the month" there is no retry day, so a failed send on that day is not retried by the schedule and the admin sends the missing managers manually
- a tenant with no saved settings is "not set": there is no default on or default day; the scheduled run does not send for a tenant that is not set, and the settings screen shows "Not set" until a tenant admin saves a choice
- manual send does not depend on these settings and is always available to the tenant admin
- the scheduled run skips any manager who already has a `sent` row for that month from any trigger; a manual resend is still possible
- the scheduled run never syncs the attendance report itself

Proposed freshness and content behavior:

- the scheduled run depends on a scheduled attendance report sync job (specified in `reports-attendance`, route `/api/internal/attendance/report-sync`) that runs first the same morning (sync 00:00 UTC = 05:30 to 06:29 IST, then this job 02:00 UTC = 07:30 to 08:29 IST, both before 09:00 IST and in that order); if that job fails or is late the LOP email can still use an out-of-date report until the freshness check is built
- Implemented: the scheduled run checks that the saved report was synced after the report month ended and has no unsynced changes, records the result in the run's `freshness` (`current`, `out_of_date`, `never_synced`, `not_applicable` for months frozen with payroll's own copy), and when it is `out_of_date` or `never_synced` sends nothing and sets the run to `waiting_for_sync` with the reason; a tenant with a `waiting_for_sync` run is checked again on each daily run until the end of the calendar month. Not built yet: the `not_sent_out_of_date` end state at month end and the admin notification; this check is a safety net for when the sync job fails or is late, not a replacement for the sync job
- the daily dispatcher cannot make day-1 attendance data final; whether the data is complete on the send day is a tenant policy choice (see Business Rules, "Data not final on the send day")
- the rendered subject and body are saved before the provider call

## 3. Data Ownership

Existing table:
- `lop_report_deliveries` (`LopReportDelivery`): one row per manager attempt. Holds tenant, manager, requester (optional), period, trigger, report source, status, idempotency key (unique), manager email, team name, team size, LOP employee count, total LOP days, error message, sent time.

Implemented additions to `lop_report_deliveries` (all optional, so existing rows keep working):
- `run_id` pointing to the run record
- `attempt_count`

Proposed additions to `lop_report_deliveries`:
- `subject_snapshot`
- `body_html_snapshot` (cleared after the retention period)

Implemented tables:
- `lop_report_settings` (`LopReportSettings`), one per tenant:
  - `tenant_id` (unique), `automatic_delivery_enabled`, `send_day_of_month` (1 to 27, empty when the choice is the end of the month), `send_on_month_end` (true or false; exactly one of the two is used); a tenant with no record is "not set"
  - `updated_by_membership_id` (optional), `created_at`, `updated_at`
  - the timezone is not copied here; it stays in `TenantSettings.defaultTimezone`
- `lop_report_runs` (`LopReportRun`), one row per scheduled tenant-and-month, and one per manual action:
  - `tenant_id`, `period_year`, `period_month`
  - `trigger_type` (`scheduled`, `manual`), `recipient_mode` (`all`, `selected`)
  - `requested_by_membership_id` (empty for scheduled)
  - `schedule_key` (unique, scheduled only: `scheduled:{tenant}:{month}`); this stops two dispatcher runs working on the same tenant and month
  - `status`, `freshness`
  - `recipients_total`, `recipients_sent`, `recipients_failed`, `recipients_skipped`
  - `error_message`, `lease_expires_at`, `started_at`, `finished_at`

Ownership rules:
- every table is tenant-scoped
- the delivery row is the durable record of one recipient attempt
- no separate message-body table in v1; the delivery row owns the snapshots

## 4. Interface Contracts

Implemented behaviors:
- `previewLopReports(month, session)` - team list and previous deliveries for the month; tenant admin only
- `previewLopManagerReport(month, managerEmployeeId, session)` - one manager's report; tenant admin only
- `sendLopReports({ month, managerEmployeeIds? }, session)` - manual send; tenant admin only
- `runMonthlyLopReportJob(now)` - the daily job, called by `/api/internal/attendance/monthly-lop-report` after the internal scheduler check

Implemented behaviors:
- `getLopReportSettings(session)` and `updateLopReportSettings(input, session)` - tenant admin only
- `listLopReportRuns(filters, session)` and a run's recipient list - tenant admin only
- a delivery's saved body is returned only by a single-delivery detail read, never in list results (saved body snapshots remain proposed)
- `sendLopReports` and `runMonthlyLopReportJob` create or claim a run record

## 5. Business Rules

### Daily dispatcher
For each active tenant, in this order: tenants with no unfinished scheduled run first (they are skipped quickly), then tenants with an unfinished run, the one served least recently first. A big tenant that used up a whole run therefore waits behind tenants that were not reached yet, so one large tenant cannot starve the others. When the time budget stops the job, the ids of the tenants not reached are returned and logged:
1. read the tenant's settings and its local date; a tenant with no settings is `not_set`
2. not due when the tenant is `not_set`, automatic delivery is off, or the local day is before the send day, after the send day plus 2, or past the end of the month; for "End of the month" the send day is the month's last day and the window is that one day
3. already finished when the run for the target month is finished; stop for this tenant
4. claim the run record; skip the tenant when another run holds a live claim; take it over when the claim's lease has expired
5. check freshness, build the report, leave out managers already sent, and send to the rest
6. update the run with counts and a final status, and release the claim
7. on any error, mark the run `failed` with the message and continue with the next tenant
8. before each tenant, and before each email, check the time budget; when spent, stop and report how many tenants and managers were left; a tenant stopped part-way is recorded as `completed_with_failures` or `running` with its unsent managers still pending, and the next run continues with only those managers (managers already sent are skipped)

Pacing: one email at a time, with at least one second between the start of one provider request and the next. The pacing applies across tenants in the same run. At this speed a 60-second job sends at most about 45 emails, so a tenant with many managers can take more than one run.

The target month is always the month before the tenant's local month, whichever send day the tenant chose. A retry stays on the same target month because it cannot cross into the next calendar month.

Run statuses: `running`, `completed`, `completed_with_failures`, `finished_with_failures`, `waiting_for_sync`, `not_sent_out_of_date`, `no_recipients`, `failed`. `completed`, `finished_with_failures`, `no_recipients` and `not_sent_out_of_date` are finished. `completed_with_failures` means some managers failed and a later run may still retry at least one of them; `finished_with_failures` means some managers failed and none can be retried any more (retry limit reached or provider outcome unknown), so the run is not claimed or rebuilt again. A manager the schedule gave up on counts as failed, never as skipped, so the run cannot read `completed` while a manager never received the email. Manual runs also have a lease; a manual run still `running` after its lease is shown as `failed`. The others are retried by the next daily run while the window is open (three days for failed sends; until month end for `waiting_for_sync`). A claim is a short lease, for example 15 minutes.

### Freshness of the saved report (Proposed)
Two separate causes can make the email carry wrong numbers. They have different fixes.

**A. The saved report is not synced automatically.**
- today nothing syncs the saved report; an admin syncs it by hand, so the scheduled email can use a report older than the latest attendance changes
- fix: a scheduled attendance report sync job, specified in `reports-attendance`, that runs before this dispatcher on the same day; this job is a dependency of the LOP schedule and is not part of this module
- Vercel schedules run independently and the order is not guaranteed, so the dispatcher must not assume the sync worked; at send time it checks the saved report and records `freshness` on the run:
  - `up_to_date`: the report's last sync time is later than the end of the report period's last day in the tenant timezone, and the report has no unsynced changes (`changed_since_sync_at` is empty)
  - `out_of_date`: it was last synced before the period ended, or has unsynced changes
  - `never_synced`: the saved report has no sync time
- a report that is finalized, or a payroll month no longer open, cannot be synced; it is locked and is treated as `up_to_date`
- payroll's stored copy of an approved month is treated as `up_to_date`
- a month never saved uses the live calculation and is treated as `up_to_date`
- decided policy: the scheduled run never sends an `out_of_date` or `never_synced` report; it puts the run in `waiting_for_sync`, sends nothing, and checks again on each following daily run
- a `waiting_for_sync` run keeps being checked until the end of the tenant's calendar month (this is longer than the three-day retry window, which is for failed sends); as soon as the report is current the run sends
- if the report is still not current on the last day of the month, the run becomes `not_sent_out_of_date` (finished) and the month is not sent automatically; an admin can still send manually at any time
- a run in `waiting_for_sync` or `not_sent_out_of_date` must be visible to the tenant admin in history, and the admin must be notified (through `notifications`), because otherwise the report silently does not go out
- consequence: a tenant whose report is never synced receives no scheduled report; this is a deliberate change from today, so the attendance report sync job must be in place before this rule is switched on
- the email already shows "Attendance data as of ..." with the report's last sync time; no line is shown when there is no sync time
- once the sync job exists, `waiting_for_sync` should be rare; it remains as protection against a failed or late sync

**B. Data not final on the send day.**
- a sync copies only what exists at that moment; a missing check-out, a pending attendance correction or an unapproved leave on day 1 is still counted as it stands, and a later correction does not send a corrected email
- a sync job does not fix this; only the choice of send day, or a deliberate wait, does
- rules:
  - a tenant with no settings is "not set" and receives no scheduled report until an admin chooses a send day; this is a deliberate change from today, when every tenant is sent on days 1 to 3
  - the settings screen tells the admin that a later send day suits tenants whose corrections and leave approvals are still being completed at the start of the month
  - a manual resend after corrections is allowed and is recorded as a manual send
  - the saved email body and the "data as of" line show what the manager was told
- open: whether to also warn the admin, on the run record, when pending corrections or leave exist for the month at send time (see Open decisions)

### Send modes
| Trigger | Mode | Meaning |
|---|---|---|
| Scheduled | `all` | every eligible manager not already sent this month |
| Manual | `all` | every eligible manager, including those already sent (a resend) |
| Manual | `selected` | one or more chosen eligible managers; at least one required |

Scheduled with `selected` is invalid.

Which month is sent:
- the scheduled run always sends the previous month's report, whichever send day the tenant chose
- a manual send lets the tenant admin choose the month (`month` is part of the request), so any month can be sent or resent
- "already sent this month" is checked per manager and per month, so a manual send for a different month never affects the scheduled run's month
- the freshness rule (waiting for a current report) applies to the scheduled run only; a manual send is not blocked by it, and the "Attendance data as of" line in the email tells the manager how current the data was

### Delivery lifecycle
1. resolve tenant, month, trigger and mode; check a manual selection against eligible managers
2. create or claim the run record (Proposed)
3. build the report and render the final subject and HTML body from the tenant's email template; rendering must be separate from sending (Proposed)
4. create the delivery row as `processing` with its key, the manager's email, the report source and summary counts, and the rendered content (Proposed)
5. submit the same subject and body to the email provider, one email at a time at the pace above; on a 429 answer wait and retry (a small fixed number of times) before recording `failed`; look up the company name and admin email once per tenant, not once per manager
6. update the row with the result

Delivery statuses: `processing`, `sent`, `failed`; Proposed: `outcome_unknown`.
- Proposed: a row left in `processing` past the lease becomes `outcome_unknown`; it is never resent automatically because the provider may already have accepted it; an admin can resend manually
- Proposed: a scheduled `failed` row is retried by the next run inside the window, up to three attempts
- today, "skipped" (already sent or processing) is only returned to the caller and is not stored

### Saved content and retention (Proposed)
- the delivery row saves the subject and body actually submitted, not the template
- the body holds employee LOP details; only tenant admins may read it, and only from one delivery's detail view; lists show metadata only
- provider response is stored only if useful and sanitized; never credentials or tokens
- proposed retention: keep the body 90 days, then clear it and keep the metadata; the period must be confirmed before production

### UI
- Settings > Attendance > LOP report has two clearly different screens:
  - **View screen (default):** read-only. Shows the state ("Not set", "On" or "Off"), the send day, the local send window, the next due date, the note that the report sent is always the previous month's and that a failed send is retried for up to 3 days, who last changed it and when, and the last run's status. It has an "Edit" button and no form fields.
  - **Edit screen:** opened by "Edit". Shows the on or off switch and the send day (a list of 1 to 27 followed by "End of the month", no empty choice), the later-send-day hint, and "Save" and "Cancel" buttons. Nothing is saved until "Save". A rejected save shows the error and keeps the screen open. "Cancel" returns to the view screen with nothing changed.
- the job runs at 01:00 UTC: the email goes out in the early morning for tenants east of UTC and in the evening of the same local date for tenants far west of UTC; the screen shows the local time
- LOP report workflow: manual send with "All eligible managers" and "Selected managers"; it shows who was already sent this month
- a history of runs and, inside a run, its recipients, for tenant admins only
- wording must say "accepted by the email provider", not "delivered"

## 6. Failure Cases
Implemented behavior that is a known weakness (each is fixed by a Proposed rule above):
- the job rebuilds every tenant's full report on days 2 and 3 before finding managers were already sent
- an error while building one tenant's report ends the loop; later tenants are missed that day
- all tenants run in one request with no time budget and no set `maxDuration`
- a scheduled row stuck in `processing` is never retried and never shown
- a tenant with no eligible managers, or one that was skipped, leaves no record
- a manual send followed by the scheduled run on the same day emails the manager twice
- every tenant gets days 1 to 3 and cannot turn the schedule off
- the scheduled email may carry out-of-date attendance data because nothing syncs the saved report automatically (fixed by the attendance report sync job plus the freshness check)
- the scheduled email may carry data that is not final on the send day, such as missing check-outs or pending corrections and leave, and no corrected email follows (policy choice, see Business Rules)

Expected failures:
- cross-tenant access to a delivery or run -> not found
- non-admin send, preview or settings access -> forbidden
- manual `selected` with no manager, or a manager not eligible for the tenant -> validation error
- scheduled with `selected` -> validation error
- send day outside 1 to 27 (including 28, 29, 30, 31 as numbers), a day given together with "End of the month", neither given, or an enabled value that is not true or false -> validation error
- internal job called without the scheduler secret -> rejected
- provider failure -> row `failed` with the error, run `completed_with_failures`
- provider "too many requests" (429) -> wait and retry in the same run; only `failed` when the retries are used up
- time budget spent with managers left -> run stays unfinished, unsent managers continue on the next run
- time budget spent during a 429 retry -> nothing was sent, so the attempt is not counted: a row created in this call is removed, a retried row goes back to `failed` with its earlier attempt count
- manual send out of time -> the managers not yet tried are returned as `deferred` and the run records how many were not sent; the admin sends them again. The manual route has a 60-second limit and a 50-second send budget
- a delivery left in `processing` past the lease, scheduled or manual -> `outcome_unknown`, so a dead manual attempt does not block the manager in the scheduled run
- an error in the middle of a tenant or manual run -> the run is `failed` and keeps the counts of what was already sent and failed
- provider outcome unknown -> row `outcome_unknown`, no automatic resend

## 7. Audit Requirements
Audit events required for:
- manual LOP send (who, month, mode, counts)
- LOP settings changed (who, old and new values)
- Proposed: scheduled run finished (tenant, month, status, counts, freshness)
- Proposed: a delivery body read from the detail view

Audit must never contain the email body, credentials or tokens.

## 8. Tests Required
- a report is grouped by manager; employees without a manager, email or active manager account are left out with a warning
- the saved report is used when present, payroll's copy for an approved month, live calculation otherwise
- manual all and manual selected send the right managers; a resend uses a new key
- a scheduled send twice for one month emails each manager once; a `failed` row is retried
- the daily job skips a tenant outside local days 1 to 3 today
- a tenant that is not set, off, before the send day, after the window, or already finished is skipped without building a report
- Proposed: one tenant's failure is recorded and later tenants still run
- Proposed: the time budget stops the loop and the next run continues
- Proposed: emails go out one at a time, no faster than one per second across tenants
- Proposed: a 429 from the provider is retried after a wait in the same run and is not recorded as `failed` until the retries are used up
- Proposed: a tenant with more managers than fit in one run finishes over two runs, with no manager emailed twice
- Proposed: company name and admin email are looked up once per tenant
- Proposed: two overlapping runs do not both process one tenant; an expired claim is taken over
- Proposed: a manager already sent manually is skipped by the scheduled run
- Proposed: a stuck `processing` row becomes `outcome_unknown` and is not resent
- a tenant with no settings is "not set" and is skipped by the schedule; send day 0, 28, 29, 30 and 31 are rejected as numbers; "End of the month" sends on the 28th in February (the 29th in a leap year), the 30th in November and the 31st in December, always the previous month's report, with no retry day; send day 27 in February retries on the 28th at most; a retry never moves to the next month's report; view screen shows no form fields, edit screen saves only on "Save", "Cancel" discards, and a rejected save shows the error
- Proposed: freshness is `up_to_date` only when the report was synced after the period's last day ended and has no unsynced changes; synced earlier, or changed since, is `out_of_date`
- Proposed: a finalized report, an approved payroll month's stored copy and a live calculation are all `up_to_date` and never wait
- Proposed: an `out_of_date` or `never_synced` report is never sent by the schedule; the run is `waiting_for_sync` and is checked again each day
- Proposed: once the report becomes current inside the month, the next daily run sends it
- Proposed: if the report is still not current on the last day of the month, the run becomes `not_sent_out_of_date` and nothing is sent; a manual send still works
- Proposed: the admin sees both states in history and is notified
- Proposed: when the sync job did not run or failed, the dispatcher still behaves correctly using the freshness check alone
- the settings screen shows the later-send-day hint, and a manual resend after corrections is allowed and recorded as manual
- Proposed: the saved body matches what was submitted; the body clears after retention; list results never include it

## 9. SSOT Rule
The scheduled send must never email the same manager twice for the same month, and must never let one tenant's failure stop another tenant. `sent` must never be described as inbox delivery. If the schedule window, settings fields or statuses change, update `reports-attendance` and `tenant-settings` in the same change.

## 10. Implementation Notes
Implemented:
- manual send, the daily job (days 1 to 3), the per-manager delivery record, and the "Attendance data as of" line in the email
- tenant scheduling settings with no-default `not_set` state, day-1-to-27 or month-end validation, audit event, per-tenant dispatcher skip, and separate view/edit screens
- the Settings > Attendance > LOP report view shows the real cron-derived local processing time, next due date, last change, and last scheduled run
- run history and recipient history are available to tenant admins

Proposed rollout, in order:
1. make the job safe: per-tenant error handling, the cheap due-and-not-finished check, a time budget (seconds and emails) with an explicit `maxDuration`, skipping managers already sent, one email at a time at about one per second with a retry on 429, and one lookup of company name and admin email per tenant
2. run record, claim and lease, `run_id`, `attempt_count` and `outcome_unknown`
3. settings: save from the screen, and make the dispatcher read it; complete
4. snapshots, separating rendering from sending, history view and retention clearing
5. freshness check, `waiting_for_sync`, `not_sent_out_of_date` and the admin notification; the attendance report sync job (its own SSOT section in `reports-attendance`) must exist and be scheduled earlier than the LOP dispatcher BEFORE this step is switched on, because without it tenants that never sync would receive no scheduled report
6. continuation for large nights (the job calls itself) and the optional Redis send counter and lock, only when the volume needs it

Open decisions (recommendation first):
- out-of-date report: decided, never send automatically until current; open sub-question: whether the dispatcher should itself run the existing attendance sync for the tenant when the report is out of date, so the send does not depend on a separate sync schedule (this would use the time budget and needs the sync's tenant-admin rules reviewed)
- day-1 data not final: show a later-send-day hint on the edit screen, allow a flagged manual resend; optionally warn the admin on the run when pending corrections or leave exist for the month
- notify tenant admins when a run fails or is waiting for sync: yes, using `notifications`
- body retention: 90 days
- continuing a large night: until continuation exists, work left over waits for the next daily run inside the three-day retry window; recommended later step (step 6): when the budget is spent and work remains, the job calls itself again with the internal scheduler secret, using the database run record as the truth; Redis may hold a shared one-per-second send counter and a short "tenant in progress" lock, and the job must fall back to the database alone when Redis is unavailable
- email provider: EmailJS has no batch send and limits sending to 1 request per second, so a night of many managers takes about one second per manager; confirm the EmailJS plan's monthly request allowance; if volume outgrows this, moving to a server mail provider with batch sending is a separate platform decision that affects every email in the product
- parallel processing of tenants: not planned, because the provider limit is shared across them

Out of scope: the attendance sync job, confirming inbox delivery, a per-tenant time of day, sending to anyone other than reporting managers.
