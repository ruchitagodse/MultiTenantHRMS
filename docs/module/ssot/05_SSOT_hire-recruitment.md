# SSOT - hire-recruitment Module (M1–M6)
## Status: Active

**Module:** `hire-recruitment`
**Project:** UJustGrow
**Source PRD:** `HRMS Hire Model — Product Requirements v4.0` (§3 Hiring Modules M1–M6)
**Depends On:** `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_hire-masters.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
This module owns the shared hiring pipeline (Phase 1 requirement and Phase 2 pipeline) used identically by internal and external streams.

It owns modules M1–M6:
- M1 Requirement (Manpower Request)
- M2 Recruitment & Sourcing
- M3 Screening
- M4 Interview Management
- M5 Selection
- M6 Offer Management

It does not own:
- onboarding/joining (see `05_SSOT_hire-onboarding.md`) — offer acceptance hands off to Pre-Joining (M7)
- contract/conversion/offboarding (see `05_SSOT_hire-contracts.md`)
- finance/fee events (see `05_SSOT_hire-finance.md`)
- client entity and masters (see `05_SSOT_hire-masters.md`)

## 2. Locked v1 Rules
- ONE pipeline for both streams; conditional fields activate based on hiring stream and commercial model.
- The two streams genuinely differ only in M1 (requirement) and in the interview round plan; M2–M6 screens, data, and recruiter experience are identical.
- A requisition becomes consumable by recruiters only when `Open`.
- The Round Plan is attached at requirement level and inherited by interviews; "Submitted to Client" is derived from the first Client-conductor round, never a manual status.
- One candidate database; a candidate can run against multiple requisitions (M:N) via the candidate↔requisition link, and per-requisition state lives on that link.
- Requisition `Hold` cascades to in-flight candidates as `On Hold — Requirement` (not rejection) and auto-releases on reopen.
- Offer Declined is its own path and is never mixed with interview rejection.
- Contract models always carry two distinct amounts — candidate compensation and client billing rate — stored separately, never conflated.
- Soft-delete only; candidate history immutable; corrections via new versions.

## 3. Data Ownership

Primary tables:
- `hire_requisitions`
- `hire_requisition_skills` (junction, N:N requisition↔skill)
- `hire_requisition_rounds` (the per-requisition round plan, ordered)
- `hire_requisition_approvals` (internal approval chain steps)
- `hire_candidates`
- `hire_candidate_requisitions` (junction link; per-req candidate state)
- `hire_screenings`
- `hire_interview_rounds` (one record per round conducted, per candidate↔requisition link)
- `hire_selections`
- `hire_offers` (with version history)
- `hire_activity_events` (history) — shared across the hire family

### 3.1 M1 Requirement (`hire_requisitions`)
Phase 1; the only module where the two streams genuinely differ. Both paths end at an `Open` requisition feeding the shared pipeline.

Path A — Internal: department raises need → vacancy template (designation, JD, budget, headcount, reporting manager, target joining date) → internal approval chain → requirement FINAL only on last approval.

Path B — External (Client): requirement arrives ready-made (role, experience, rate, location, shift, terms); internal step = Engagement Acceptance (commercial model confirmed, rates and conversion clause recorded, account owner assigned); client, client location, and SPOCs picked from the Client entity (never free-text).

Minimum `hire_requisitions` fields:
- `id`
- `tenant_id`
- `requisition_code` (auto)
- `hiring_stream` (`internal` / `external`)
- `client_id` (internal reqs reference the internal-org client)
- `position_title`
- `role_family_id`
- `experience_min_years`, `experience_max_years` (decimal)
- `number_of_positions`
- `target_joining_date`
- `budget_or_rate_monthly_inr`
- `work_model` (e.g. onsite/remote/hybrid)
- `shift`
- `payroll_relationship` (`internal` / `agency_payroll_at_client` / `client_payroll`)
- `commercial_model` (`none` / `commission_placement` / `contract_margin` / `contract_plus_conversion` / `management_fee`)
- `derived_employee_category` (resolved from the two axes)
- internal fields: `department_id`, `reporting_manager_employee_id`, `approval_chain_ref`
- external fields: `client_location_id`, `spoc_contact_ids`, `contract_term`, `conversion_clause` (eligible, window basis/days, fee basis/value), `account_owner_membership_id`
- `status`
- `positions_filled` (against approved headcount)
- `created_by_membership_id`, `created_at`, `updated_at`

`hire_requisitions` statuses: `Draft` → `Pending Approval / Acceptance` → `Open` → `On Hold` → `Closed` / `Cancelled`.

`hire_requisition_skills`: `id`, `tenant_id`, `requisition_id`, `skill_id`.

`hire_requisition_rounds` (ordered round plan): `id`, `tenant_id`, `requisition_id`, `sequence`, `round_type_id`, `conductor` (`internal` / `client`), `is_custom`, `custom_label`.

`hire_requisition_approvals` (internal chain): `id`, `tenant_id`, `requisition_id`, `step_order`, `approver_role`, `approver_membership_id`, `status` (`pending`/`approved`/`rejected`), `acted_at`, `remarks`.

### 3.2 M2 Recruitment & Sourcing (`hire_candidates`, `hire_candidate_requisitions`)
One candidate database; candidates linked to requisitions.

Minimum `hire_candidates` fields:
- `id`, `tenant_id`
- `full_name`
- `phone` (10-digit normalized; nullable for internally-sourced candidates)
- `email` (validated; nullable for internally-sourced candidates)
- `current_city_id` (→ geography)
- `current_ctc_monthly_inr`, `expected_ctc_monthly_inr` (converter for LPA/k inputs at UI)
- `total_experience_years`, `relevant_experience_years` (decimal)
- `notice_period_id` (master)
- `owner_membership_id` (recruiter; ownership separate from source)
- `resume_file_ref`
- `is_flagged` (e.g. absconding flag from offboarding; visible on duplicate-check hits)
- `created_at`, `updated_at`

Minimum `hire_candidate_requisitions` (link; per-req candidate state) fields:
- `id`, `tenant_id`, `candidate_id`, `requisition_id`
- `source_channel_id`, `source_sub_value` (platform/referrer/agency/tool)
- `status` (candidate-on-req)
- `application_date`, `resume_shared_to_client_date`
- `owner_membership_id`
- `on_hold_due_to_requirement` (boolean, set by req Hold cascade)
- `created_at`, `updated_at`

`hire_candidate_requisitions` statuses (candidate-on-req): `Sourced` → `Screening` → `In Interview` → `Submitted to Client` → `Selected` → `Offer` → `Joined`; plus `Rejected`, `Withdrawn`, `On Hold`.

### 3.3 M3 Screening (`hire_screenings`)
Recruiter validation before formal interviews / client submission. Eligibility checked against the req: skills, experience, budget vs expected CTC, notice period vs target joining, location/shift fit.

Minimum `hire_screenings` fields:
- `id`, `tenant_id`, `candidate_requisition_id`
- `screening_date`, `screened_by_membership_id`
- `score` (1–5)
- `confirmed_ctc_monthly_inr`, `confirmed_notice_period_id`, `confirmed_availability_date`
- `outcome`, `reason_id` (rejection reason master where rejected)
- `remarks` (free-text preserved)
- `created_at`, `updated_at`

`hire_screenings` statuses: `Pending` → `Screened — Shortlisted` / `Rejected` / `Not Reachable` / `Not Interested` / `On Hold — Requirement`.

### 3.4 M4 Interview Management (`hire_interview_rounds`)
Executes the requisition's Round Plan. One record per round; the Conductor property (Internal/Client) unifies both streams.

Minimum `hire_interview_rounds` fields:
- `id`, `tenant_id`, `candidate_requisition_id`
- `sequence`, `round_type_id`, `conductor` (`internal` / `client`)
- `scheduled_at`, `mode_id`, `mode_link_or_venue`
- `internal_interviewer_membership_ids` (when conductor = internal)
- `client_panel_contact_ids` (when conductor = client)
- `outcome` (`Cleared` / `Rejected` / `Hold` / `No Show` / `Rescheduled`)
- `outcome_reason_id` (rejection or hold reason master where applicable)
- `rating`
- `panel_or_client_feedback`, `candidate_experience_feedback`
- `client_feedback_date` (when conductor = client)
- `external_portal_submitted` (boolean), `external_portal_reference`, `external_portal_submitted_date` (VMS-type, where the client uses one)
- `follow_up_date` (for Hold with auto-reminders)
- `reschedule_history` (kept)
- `created_at`, `updated_at`

`hire_interview_rounds` statuses: `Scheduled` → `In Progress` → `Cleared` / `Rejected` / `Hold` / `No Show` / `Rescheduled`; plus `Awaiting Schedule`.

Derived rule: the first round where `conductor = client` marks the candidate↔req link as `Submitted to Client` and stamps `resume_shared_to_client_date`.

### 3.5 M5 Selection (`hire_selections`)
Formal selection decision after the final round is cleared.

Minimum `hire_selections` fields:
- `id`, `tenant_id`, `candidate_requisition_id`
- `justification`
- `recommended_compensation_monthly_inr`, `budget_monthly_inr`
- `approval_workflow_ref`
- internal: `hiring_manager_membership_id`, `hr_approver_membership_id`
- client stream: `client_confirmation_date`, `client_confirmation_spoc_id`
- `status`, `decided_at`
- `created_at`, `updated_at`

`hire_selections` statuses: `Recommended` → `Pending Approval` → `Approved` → `Selected`; plus `Not Approved`.

On approval: vacancy count reduced (`hire_requisitions.positions_filled++`); candidate↔req moves to `Offer`. Candidate declining after selection is recorded as `Offer Declined` (M6 path), never as interview rejection.

### 3.6 M6 Offer Management (`hire_offers`)
Compensation finalization, offer letter, acceptance tracking.

Minimum `hire_offers` fields:
- `id`, `tenant_id`, `candidate_requisition_id`
- `version` (1→N; revisions create versions with reason)
- `template_id` (letter template variant per employee category)
- `candidate_compensation_monthly_inr`
- `client_billing_rate_monthly_inr` (contract models; stored separately, never conflated)
- `joining_date`
- `expiry_at` (auto-set, configurable; default 7 days)
- `status`
- `revision_reason`, `decline_reason_id`
- `released_at`, `accepted_at`, `declined_at`
- `created_by_membership_id`, `approved_by_membership_id`
- `created_at`, `updated_at`

`hire_offers` statuses: `Draft` → `Pending Approval` → `Released` → `Accepted` / `Declined` (+reason) / `Expired` / `Revised`.

On `Accepted` → triggers Pre-Joining (M7). On `Declined` → structured Decline Reason; renegotiation path allowed via a new version.

### 3.7 Activity / History (`hire_activity_events`)
Shared append-only history for the family. Minimum fields: `id`, `tenant_id`, `entity_type`, `entity_id`, `actor_membership_id`, `event_type`, `metadata`, `created_at`. Metadata must support human-readable history (from/to status, reason, round context, version reason, etc.).

### 3.8 Required Indexes And Uniqueness
- unique `hire_requisitions(tenant_id, requisition_code)`
- unique `hire_requisition_skills(tenant_id, requisition_id, skill_id)`
- unique `hire_requisition_rounds(tenant_id, requisition_id, sequence)`
- unique `hire_candidate_requisitions(tenant_id, candidate_id, requisition_id)`
- unique `hire_interview_rounds(tenant_id, candidate_requisition_id, sequence)`
- unique `hire_offers(tenant_id, candidate_requisition_id, version)`
- index `hire_candidate_requisitions(tenant_id, requisition_id, status)`
- index `hire_candidate_requisitions(tenant_id, owner_membership_id, status)`
- index `hire_candidates(tenant_id, email)`, `hire_candidates(tenant_id, phone)` (for duplicate check)

## 4. Interface Contracts

Required requisition behaviors:
- `createRequisition(input, ctx)` (stream-aware: internal vacancy build vs external engagement acceptance)
- `updateRequisition(reqId, input, ctx)`
- `submitRequisitionForApproval(reqId, ctx)` / `recordEngagementAcceptance(reqId, input, ctx)`
- `approveRequisitionStep(reqId, stepId, input, ctx)` / `rejectRequisitionStep(reqId, stepId, input, ctx)`
- `openRequisition(reqId, ctx)`, `holdRequisition(reqId, input, ctx)`, `reopenRequisition(reqId, ctx)`, `closeRequisition(reqId, ctx)`, `cancelRequisition(reqId, ctx)`
- `setRequisitionRoundPlan(reqId, rounds, ctx)` (defaults from client round config; per-req override)
- `listRequisitions(filters, ctx)`, `getRequisition(reqId, ctx)`

Required candidate/sourcing behaviors:
- `createCandidate(input, ctx)` (duplicate check on email + phone, 12-month lookback, recruiter override + justification)
- `updateCandidate(candidateId, input, ctx)`
- `linkCandidateToRequisition(candidateId, reqId, input, ctx)`
- `listCandidates(filters, ctx)`, `getCandidate(candidateId, ctx)`
- `listRequisitionCandidates(reqId, filters, ctx)`
- `reassignCandidateOwner(candidateRequisitionId, input, ctx)` (TA Lead)

Required screening/interview/selection/offer behaviors:
- `recordScreening(candidateRequisitionId, input, ctx)`
- `scheduleInterviewRound(candidateRequisitionId, input, ctx)`, `recordInterviewOutcome(roundId, input, ctx)`, `rescheduleInterviewRound(roundId, input, ctx)`, `recordExternalPortalSubmission(roundId, input, ctx)`
- `recordSelection(candidateRequisitionId, input, ctx)`, `approveSelection(selectionId, input, ctx)`
- `createOffer(candidateRequisitionId, input, ctx)`, `approveOffer(offerId, ctx)`, `releaseOffer(offerId, ctx)`, `reviseOffer(offerId, input, ctx)`, `recordOfferResponse(offerId, input, ctx)` (accept/decline + reason)

Required candidate-on-req filters/lists: by requisition, owner, status, source channel, client, aging.

HTTP surfaces (representative, `/api/v1/hire/...`):
- `GET/POST /api/v1/hire/requisitions`, `GET/PATCH /api/v1/hire/requisitions/[reqId]`
- `POST /api/v1/hire/requisitions/[reqId]/round-plan`, `.../approvals/[stepId]`, `.../open`, `.../hold`, `.../reopen`, `.../close`, `.../cancel`
- `GET/POST /api/v1/hire/candidates`, `GET/PATCH /api/v1/hire/candidates/[candidateId]`
- `POST /api/v1/hire/requisitions/[reqId]/candidates` (link)
- `POST /api/v1/hire/candidate-requisitions/[linkId]/screening`
- `POST /api/v1/hire/candidate-requisitions/[linkId]/interview-rounds`, `PATCH /api/v1/hire/interview-rounds/[roundId]`
- `POST /api/v1/hire/candidate-requisitions/[linkId]/selection`, `POST /api/v1/hire/selections/[selectionId]/approve`
- `POST /api/v1/hire/candidate-requisitions/[linkId]/offers`, `PATCH /api/v1/hire/offers/[offerId]`, `.../approve`, `.../release`, `.../revise`, `.../response`

UI surfaces (ESS-primary; see `05_SSOT_hire.md` §4A):
- `/ess/hire` operations (functional-role gated): `/ess/hire/requisitions`, `/ess/hire/requisitions/[reqId]`, `/ess/hire/candidates`, `/ess/hire/candidates/[candidateId]`, `/ess/hire/pipeline` (per-req pipeline board) — recruiter/ta_lead/account_manager run sourcing→offer; hiring_manager raises and acts on their own internal reqs and selection recommendation; internal interviewers see assigned rounds and capture feedback
- `/app/hire` governance: `/app/hire/requisitions` (tenant-wide oversight, access correction, ownership reassignment, archival) and approval-chain configuration

## 5. Business Rules
- Requisition becomes FINAL/`Open` only after the last internal approval (Path A) or after engagement acceptance (Path B).
- A position is visible to recruiters only when the requisition is `Open`.
- Vacancy count is tracked against approved headcount; selection approval decrements remaining positions; a requisition auto-closes or stays open per remaining positions.
- Requisition `Hold` cascades: in-flight candidates flag `On Hold — Requirement` (screening/interview state preserved, not rejected) and auto-release on reopen.
- External requisitions must pick client, client location, and SPOCs from the requisition's own client only.
- Round plan defaults from Client Round Configuration (internal default plan for internal reqs) and is adjustable per requisition.
- Candidate is created once; duplicate check on email + phone with a 12-month lookback at creation; recruiter override requires justification (audited).
- Internally-sourced candidates may have null contact details without validation failure.
- Candidate ownership (recruiter user) is separate from source channel.
- Three submission dates are tracked on the candidate↔req link: Application Date, Resume Shared (to client) Date, and per-round Interview Dates. Submission SLAs are reporting rules, not data columns.
- Screening rejections always carry a Rejection Reason from the master; remarks free-text is preserved.
- Conductor = Internal → interviewer is an internal user; Conductor = Client → interviewer is a client contact (SPOC/panel) with client feedback and feedback date tracked.
- Two feedback channels per round: panel/client feedback and candidate experience feedback.
- Interview outcomes: Cleared (auto-advance), Rejected (+reason), Hold (+reason, follow-up date, auto-reminders), No Show, Rescheduled (+reason, history kept).
- Selection requires final round cleared; approval per configured workflow (internal: hiring manager + HR; client stream: client confirmation recorded with date and SPOC).
- Offer is built from the template variant per employee category; for contract models, candidate compensation and client billing rate are both stored and never conflated.
- Offer requires approval before release; expiry auto-set (configurable, default 7 days); revisions create versions with reason.
- Offer acceptance triggers Pre-Joining (M7); decline records a structured Decline Reason; renegotiation via revision is allowed.
- Offer Declined is a distinct path and must never be recorded as interview rejection.
- All status changes record activity events with human-readable metadata.

## 6. Failure Cases
- cross-tenant requisition/candidate/interview/offer access → not found
- recruiter accessing a non-`Open` requisition's candidates as if active → forbidden/validation per role
- external requisition referencing another client's location/SPOC → validation error
- linking the same candidate to the same requisition twice → conflict
- duplicate candidate (email+phone within 12 months) without override+justification → conflict
- recording interview outcome on a round out of sequence / not scheduled → conflict/validation error
- approving selection before final round cleared → conflict
- releasing an offer without approval → conflict
- responding to an expired offer → conflict
- mixing offer-decline into interview-rejection path → validation error
- unauthorized action for the functional role (e.g. recruiter approving an offer; hiring manager editing a candidate) → forbidden

## 7. Audit Requirements
Audit events required for:
- requisition created / submitted / approved / engagement-accepted / opened / held / reopened / closed / cancelled
- requisition round plan changed
- candidate created (incl. duplicate-override justification) / updated / owner reassigned
- candidate linked to requisition
- screening recorded (incl. outcome + reason)
- interview round scheduled / outcome recorded / rescheduled / external-portal submission
- selection recorded / approved / not approved
- offer created / approved / released / revised / accepted / declined (+reason) / expired

## 8. Tests Required
- internal requisition becomes Open only after the final approval step
- external requisition becomes Open only after engagement acceptance
- non-Open requisition is not exposed to recruiter sourcing
- requisition Hold cascades to in-flight candidates as On Hold — Requirement and auto-releases on reopen
- external requisition rejects another client's location/SPOC
- round plan defaults from client round config and accepts per-req override
- candidate duplicate check (email+phone, 12-month) blocks without override and allows with justified override
- internally-sourced candidate with null contacts is accepted
- candidate↔req uniqueness prevents double linking
- "Submitted to Client" is derived from the first client-conductor round and stamps resume-shared date
- internal-round vs client-round rejection ratio is derivable from round records
- screening rejection requires a rejection reason master value
- interview Hold sets follow-up date and triggers reminder workflow
- selection approval decrements remaining positions and moves candidate to Offer
- offer stores candidate compensation and client billing rate separately for contract models
- offer requires approval before release and auto-expires per configured days
- offer revision creates a new version with reason
- offer decline records a structured decline reason and is not an interview rejection
- offer acceptance triggers Pre-Joining handoff
- functional-role permissions enforced (recruiter cannot approve offers; hiring manager cannot edit candidates; finance cannot edit pipeline)
- cross-tenant access returns not found

## 9. SSOT Rule
Recruitment code must keep one pipeline for both streams, derive "Submitted to Client" from the round plan, keep candidate compensation and client billing rate separate, treat Offer Declined as its own path, and preserve candidate history immutably. Stream/commercial differences are conditional fields, not separate flows.
