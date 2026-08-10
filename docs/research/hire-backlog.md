# Hire Module — Development Backlog (Jira)

> **Source of truth:** the hire SSOT family — `module/ssot/05_SSOT_hire.md` (overview), `-masters`, `-recruitment` (M1–M6), `-onboarding` (M7–M12), `-contracts` (M13–M15), `-finance` (M16–M17).
> **How to use:** each `HIRE-*` heading = one Jira **Story**; the **Tasks** become **Sub-tasks** (hours = original estimate); **Acceptance Criteria** and **Test cases** paste into the story. Every story must satisfy the Invariants below — they are not restated per story.

## Invariants — Definition of Done for EVERY story (`hire` §0A)
1. One candidate DB; candidate↔requisition is **M:N**.
2. Client children (locations, SPOCs, billing config, round config) **always under the client**, never flat masters.
3. Employee category is **derived** from `payroll_relationship × commercial_model`.
4. Conversion fee applies **only within the configured window** (Model C).
5. Every billable moment becomes **exactly one idempotent fee event**.
6. Finance **approval/dispatch obey segregation of duties** (separate configurable gate).
7. **Tenant-scoped + audited + soft-delete**; cross-tenant access → **404**.
8. **"Submitted to Client" is derived** from the first Client-conductor round.
9. **Onboarding track (FULL/LIGHT) is driven by payroll**, not hiring stream.
10. **Joining creates the `employees` record exactly once** (handoff boundary).
11. **One pipeline** for both streams — differences are conditional fields, not separate flows.
12. **Candidate history is immutable** — corrections via new versions.
13. **ESS-primary, functional-role gated**; client management + finance ops dual-owned (`role` OR `tenant_admin`); panel is never the authz source.

## Epics & sequence
- **EPIC HIRE-FND — Foundation:** HIRE-1, HIRE-2
- **EPIC HIRE-MST — Masters:** HIRE-3, HIRE-4, HIRE-5
- **EPIC HIRE-REC — Recruitment (M1–M6):** HIRE-6 → HIRE-13
- **EPIC HIRE-ONB — Onboarding (M7–M12):** HIRE-14 → HIRE-18
- **EPIC HIRE-CON — Contracts (M13–M15):** HIRE-19 → HIRE-21
- **EPIC HIRE-FIN — Finance (M16–M17):** HIRE-22 → HIRE-24
- **EPIC HIRE-XC — Cross-cutting:** HIRE-25, HIRE-26

---

# EPIC HIRE-FND — Foundation

## HIRE-1 · Hire data & audit foundation
**SSOT:** `hire` §2/§6/§9 + `03B` · **Points:** 5
**Description:** Stand up the tenant-scoped data layer for the hire module: Prisma base, shared `hire_activity_events`, audit writing, soft-delete, INR-numeric money + tenant-timezone helpers, and route→service→repository scaffolding per the locked stack.
**Acceptance Criteria:**
1. Every hire table includes `tenant_id`, sourced from server session, never the request body.
2. Cross-tenant access returns **404** (not 403) at the repository layer.
3. `hire_activity_events` exists with the SSOT minimum fields.
4. Audit-write helper records who/when/before-after and is **non-blocking** on failure.
5. Soft-delete hides records but preserves history.
6. Money stored as INR numeric; a shared formatter keeps display separate.
7. Business-date helper evaluates in tenant default timezone.
8. Writes flow route handler → service → repository only.
9. Redis idempotency helper available for POST endpoints.
10. Migration applies cleanly and is reversible.
**Tasks:**
- **Design hire schema foundation & conventions — 6h** — Define the cross-cutting columns every hire table carries (`tenant_id`, `status`, `created_at`/`updated_at`, soft-delete `deleted_at`), naming conventions, shared enums, and the `hire_activity_events` shape. Produce a short ERD/notes doc covering tenant scoping, INR-numeric money, ISO/tenant-timezone dates.
- **Implement base Prisma models + migration — 6h** — Add the foundation Prisma models (`hire_activity_events`, audit store) + shared conventions + `tenant_id` indexes. Generate a reversible migration and verify a clean apply on a fresh DB.
- **Tenant-scoped repository base layer — 5h** — Base repository/helper that injects `tenant_id` from `SessionContext`, rejects client-supplied tenant_id, and returns **404 (not 403)** on cross-tenant access; reusable list/get/create/update/soft-delete primitives.
- **Audit + activity-event service — 5h** — `writeAudit(event, before, after, actor)` + `recordActivity(entityType, entityId, eventType, metadata)`. Audit writes must be **non-blocking** (failure logged, never rolls back the primary tx); activity metadata supports human-readable history.
- **Shared money/date/error utils + idempotency — 3h** — INR-numeric money type + formatter (storage vs display separate), tenant-timezone business-date helpers, typed business errors (`NotFound→404`, `Validation`, `Conflict`, `Forbidden`) mapped to HTTP, and a Redis idempotency-key helper for POST.
- **Foundation unit/integration tests — 4h** — Cover cross-tenant→404, audit-failure-doesn't-roll-back, soft-deleted-hidden-but-queryable, activity-recorded, idempotent-POST-retry. **(≈29h)**
**Test cases:** cross-tenant read → 404 · audit failure doesn't roll back primary write · soft-deleted hidden but queryable · activity recorded on sample write · idempotent POST returns same result on retry.

## HIRE-2 · Functional roles & panel access
**SSOT:** `hire` §4/§4A · **Points:** 5
**Description:** Module-scoped hire functional roles (8) layered on employee membership, ESS-primary gating, `/app` governance, dual-owned client/finance, and the finance approval/dispatch SoD gate.
**Acceptance Criteria:**
1. 8 functional roles (`recruiter`…`management`) assignable to employees, audited.
2. Capabilities resolved in the service layer, not from the calling panel.
3. A normal employee with no hire role sees **no** hire navigation.
4. `/ess/hire/*` surfaces gated by functional role.
5. `/app/hire/*` governance gated by `tenant_admin`/`hire_admin`.
6. Client management authorized as `account_manager` OR `tenant_admin`.
7. Finance ops authorized as `finance` OR `tenant_admin`.
8. Invoice approval & dispatch require a separate configurable gate.
9. Shared APIs enforce identical authz from either panel.
10. Functional capability requires valid tenant membership.
**Tasks:**
- **Role-assignment model + migration — 4h** — `hire_functional_role_assignments` (`tenant_id`, `membership_id`, `role`, `assigned_by`, timestamps), unique per `(tenant, membership, role)`; the 8 roles enumerated; reversible migration.
- **Authorization resolver & capability helpers — 6h** — `resolveHireCapabilities(ctx)` (loads functional roles + tenant role) plus shared helpers (`canManageClients`, `canRunFinanceOps`, `canApproveInvoice`…) encoding **dual-owned** (`role` OR `tenant_admin`) and the **SoD** gate; pure service-layer, panel-agnostic.
- **ESS navigation & route gating — 4h** — Gate `/ess/hire` nav + routes by functional-role assignment; an employee with no hire role sees zero hire entries. Wire the check into the ESS shell.
- **`/app` governance gating — 3h** — Gate `/app/hire` governance + masters surfaces to `tenant_admin`/`hire_admin`; hidden from non-admins.
- **Dual-owned + SoD policy + assignment UI — 4h** — Enforce dual-owned authz for client mgmt & finance ops, and the invoice approval/dispatch SoD gate (separate approver flag; creator ≠ approver). Add an audited role-assignment screen.
- **Tests — 5h** — no-role employee → no access · recruiter sees `/ess/hire` only · client mgmt works for account_manager & tenant_admin · finance creator can't approve+dispatch own invoice · panel can't bypass authz. **(≈26h)**
**Test cases:** no-role employee → no access · recruiter sees `/ess/hire` only · client mgmt works for both roles · finance creator can't approve+dispatch own invoice · panel can't bypass authz.

---

# EPIC HIRE-MST — Masters

## HIRE-3 · Hire independent masters
**SSOT:** `hire-masters` §3.2–3.3 · **Points:** 8
**Description:** CRUD for parent-less hire masters (geography, skill, designation, source channel, notice period, round type, interview mode, reason masters, document types, letter/asset/fee/tax/payment), admin-gated, seedable, deactivate-not-delete.
**Acceptance Criteria:**
1. All masters from §3.2 exist, tenant-scoped, with required uniqueness.
2. Master management is `hire_admin`-gated in `/app`.
3. Seeded system values are deactivatable but not hard-deletable.
4. Reason masters are structured (`rejection`/`hold`/`offer_decline`/`offboarding`) with behavior flags.
5. Free-text reasons rejected where a reason master exists.
6. Neutral-wording / no-protected-attribute rule enforced on reason content.
7. Deactivating a referenced value preserves historical references.
8. Document types carry `validation_kind` (PAN/Aadhaar/bank) and `supports_versions`.
9. Geography city is a single shared reference (no duplication).
10. Cross-tenant master access → 404.
**Tasks:**
- **Hire master Prisma models & migration — 6h** — Define all §3.2 master tables with `tenant_id`/`status`/timestamps and the §3.6 uniqueness constraints; reversible migration.
- **Generic master CRUD service + REST API — 6h** — Reusable `listMaster/createMasterValue/updateMasterValue/deactivateMasterValue` + `/api/v1/hire/masters/[masterKey]`; tenant-scoped, `hire_admin`-gated, deactivate-not-delete, route→service→repository.
- **Reason masters with structured kinds & flags — 4h** — Implement `hire_reasons` keyed by `reason_kind` with `note_required` + behavior flags (`auto_release_on_reopen`, `escalates`, `triggers_offboarding_path`, `flags_database_record`). Reject free-text where a master exists; enforce neutral-wording / no-protected-attributes.
- **Seed master reference data — 5h** — Idempotently seed Appendix A reasons, round types, interview modes, source channels, notice periods, document types, fee/tax/payment baselines; marked non-deletable but deactivatable.
- **Masters management UI — `/app` — 6h** — `hire_admin` screens under `/app/hire/settings/masters`: list/create/edit/deactivate per master, validation hints (PAN/Aadhaar/bank), reason-kind grouping, read-only history for deactivated values.
- **Unit/integration tests — 5h** — seeded reasons by kind · deactivate-preserves-refs · duplicate rejection · free-text-reason rejection · `validation_kind` enforcement · cross-tenant 404. **(≈32h)**
**Test cases:** seeded reasons by kind · deactivate-preserves-refs · duplicate rejection · free-text-reason rejection · `validation_kind` enforcement · cross-tenant 404.

## HIRE-4 · Client entity + children
**SSOT:** `hire-masters` §3.1 · **Points:** 8
**Description:** Build the Client aggregate — client + locations, SPOCs, billing config (1:1), round config — incl. the single internal-org client. Client management is **dual-owned**.
**Acceptance Criteria:**
1. Client CRUD with unique `(tenant_id, code)`, tenant-scoped.
2. Client locations (1:N) referencing geography city.
3. Client contacts/SPOCs (1:N) with `is_primary`.
4. Client billing config (1:1) with commercial + conversion-clause defaults.
5. Client round config (1:N, optional per role) producing the default ordered round plan.
6. Exactly one internal-org client per tenant, provisioned idempotently.
7. A child record cannot attach to a different client.
8. Dual-owned authz enforced identically from `/ess` and `/app`.
9. Per-req/contract overrides never mutate client config.
10. Cross-tenant client/child access → 404.
**Tasks:**
- **Client + children models + migration — 6h** — `hire_clients` (+`is_internal_org`, `gstin`, `account_owner`), locations, contacts, billing config (1:1), round configs; unique `(tenant,code)` + single internal-org; reversible migration.
- **Client + children CRUD service/API — 6h** — Create/update/list/archive client; manage locations/SPOCs; upsert billing config; tenant-scoped, dual-owned authz.
- **Round-config ordered plan — 4h** — Store ordered rounds per client (optional per role family), each `round_type`+`conductor`; expose as the default-plan source for requisitions.
- **`ensureInternalOrgClient` idempotent — 2h** — Create/return the single `is_internal_org` client per tenant (used by internal reqs).
- **UI — `/ess` (account_manager) + `/app` (tenant_admin) — 7h** — Client list/detail with locations/contacts/billing/round-config tabs; dual-owned.
- **Tests — 5h** — internal-org once · child rejected for foreign client · 1:1 billing enforced · dual-owned both roles · cross-tenant 404. **(≈30h)**
**Test cases:** internal-org client once · child rejected for foreign client · 1:1 billing enforced · dual-owned both roles · cross-tenant 404.

## HIRE-5 · Employee-category + document-matrix service
**SSOT:** `hire-masters` §3.4–3.5 · **Points:** 3
**Description:** Derive employee category from the two workforce axes and serve the document-type × category matrix consumed by onboarding.
**Acceptance Criteria:**
1. `resolveEmployeeCategory(payroll, commercial)` returns the correct category for every combination.
2. Category is always **derived**, never free-set.
3. `getDocumentMatrixForCategory` returns `mandatory`/`optional`/`n_a`/`per_client` for the 14 types.
4. `per_client` resolves to mandatory where the client requires it.
5. Matrix is admin-configurable; seed baseline matches §3.4.
6. Matrix changes are additive — never retro-invalidate approved documents.
7. Service is reusable by onboarding without duplication.
8. internal+none→`internal_on_roll`; client_payroll+commission→`commission_placement`; agency+contract→`contractor`.
9. All outputs tenant-scoped.
10. Source-fidelity caveat (Appendix B open item) surfaced in config/comment.
**Tasks:**
- **Category resolution service — 4h** — `resolveEmployeeCategory(payroll × commercial)` returning the canonical category for every combination; pure, reused across modules.
- **Document-matrix service + config store — 5h** — `getDocumentMatrixForCategory` returning per-type requirement (`mandatory`/`optional`/`n_a`/`per_client`); admin-configurable store; `per_client` → mandatory when the client requires it.
- **Seed matrix baseline — 3h** — Seed the 14 doc types and the §3.4 baseline values; carry the source-fidelity caveat (open item #10) in config/comment.
- **Tests — 4h** — every axis combo → category · matrix per category · per-client resolution · additive change keeps approved docs valid. **(≈16h)**
**Test cases:** each axis combo → category · matrix values per category · per-client → mandatory when required · additive change keeps approved docs valid.

---

# EPIC HIRE-REC — Recruitment (M1–M6)

## HIRE-6 · Requisition — internal path (M1 Path A)
**SSOT:** `hire-recruitment` §3.1 (internal) · **Points:** 8
**Description:** Requisition entity (skills N:N + classification axes) and the internal vacancy-build path: template + role-based configurable approval chain that opens only on final approval, referencing the internal-org client.
**Acceptance Criteria:**
1. Requisition stores all §3.1 fields incl. `payroll_relationship`, `commercial_model`, `derived_employee_category`.
2. Skills attached N:N via `hire_requisition_skills`.
3. Internal fields captured: department, reporting manager, approval chain.
4. Approval chain is role-based and **configurable** (authorities open per §12).
5. Requisition becomes `Open` only after the last approval step.
6. `requisition_code` auto-generated, unique per tenant.
7. Internal req references the internal-org client.
8. Default round plan is all-Internal conductor.
9. `positions` tracked against approved headcount.
10. Create/approve actions audited; raised via `/ess`.
**Tasks:**
- **Req + skills + approvals models + migration — 6h** — `hire_requisitions` (all §3.1 fields incl. axes), `hire_requisition_skills` (N:N), `hire_requisition_approvals` (chain steps); indexes + unique code.
- **Create + internal-path service — 6h** — Build internal req (template fields, dept, reporting manager); attach skills; resolve category; reference internal-org client; default all-Internal round plan.
- **Approval-step workflow — 5h** — Role-based configurable chain; act on steps; req `Open` only on last approval; reject blocks opening.
- **Requisition code generation — 2h** — Tenant-safe unique `requisition_code` sequence.
- **`/ess` internal requisition UI — 6h** — hiring_manager create+submit; approver action view.
- **Tests — 5h** — Open only after final approval · rejected step blocks · code unique · internal round plan all-Internal · cross-tenant 404. **(≈30h)**
**Test cases:** Open only after final approval · rejected step blocks · code unique · internal round plan all-Internal · cross-tenant 404.

## HIRE-7 · Requisition — external path + round plan (M1 Path B)
**SSOT:** `hire-recruitment` §3.1 (external) · **Points:** 5
**Description:** External requisition via engagement acceptance (commercial model, rates, conversion clause, account owner), referencing the client's own children, plus the per-req round plan defaulted from client round config.
**Acceptance Criteria:**
1. External req captures `client_id`, `client_location_id`, `spoc_contact_ids` from its own client only.
2. Engagement acceptance records commercial model, candidate rate, client billing rate, conversion clause, account owner.
3. Req goes `Open` on acceptance (no internal approval chain).
4. Round plan persisted as ordered `hire_requisition_rounds` (sequence, type, conductor).
5. Round plan defaults from client round config; per-req override without mutating config.
6. First Client-conductor round position is identifiable.
7. `payroll_relationship`/`commercial_model` set; `derived_employee_category` resolved.
8. Client billing defaults pulled but overridable on the req.
9. Cross-client location/SPOC reference rejected.
10. Create/accept audited; raised via `/ess` by `account_manager`.
**Tasks:**
- **External fields + engagement acceptance — 5h** — Extend requisition create/service for the external path (client children from own client; commercial model, candidate/client rates, conversion clause, account owner); `Open` on acceptance (no approval chain).
- **Round-plan model + default/override service — 5h** — Persist ordered `hire_requisition_rounds`; seed defaults from client round config; per-req reorder/override **without** mutating config; flag the first client-conductor round.
- **Cross-client guard + category resolution — 3h** — Reject any location/SPOC not belonging to the req's client; resolve `derived_employee_category`.
- **`/ess` external requisition UI — 6h** — account_manager screen: create external req, pick client children, set commercial terms, edit the round plan.
- **Tests — 4h** — opens on acceptance · cross-client SPOC rejected · round plan defaults+override · first client round identified. **(≈23h)**
**Test cases:** opens on acceptance · cross-client SPOC rejected · round plan defaults + override · first client round identified · cross-tenant 404.

## HIRE-8 · Requisition lifecycle + hold cascade
**SSOT:** `hire-recruitment` §3.1 · **Points:** 5
**Description:** Requisition transitions (Open/Hold/Reopen/Close/Cancel), the hold cascade flagging in-flight candidates `On Hold — Requirement` with auto-release on reopen, and vacancy tracking vs headcount.
**Acceptance Criteria:**
1. Only valid transitions allowed; illegal ones rejected.
2. `holdRequisition` flags all in-flight candidate↔req links `On Hold — Requirement`.
3. Held candidates keep their screening/interview state (not rejected).
4. `reopenRequisition` clears the flag and restores prior status.
5. `closeRequisition` only when positions filled or explicitly closed.
6. `positions_filled` never exceeds approved headcount.
7. Position visible to recruiters only when `Open`.
8. Every transition recorded as activity + audit.
9. Cancel is terminal; reopened reqs resume normal flow.
10. Hold/reopen authorized by `ta_lead`/`account_manager`/`tenant_admin`.
**Tasks:**
- **Status state-machine + guards — 5h** — Implement allowed transitions (Draft→Pending→Open→Hold/Closed/Cancelled) with validation; reject illegal moves; emit activity/audit on each.
- **Hold cascade + auto-release — 5h** — On hold, flag in-flight candidate↔req links `On Hold — Requirement` (preserve underlying status); on reopen, clear the flag and restore prior status; idempotent.
- **Vacancy/headcount tracking — 3h** — Maintain `positions_filled` vs approved headcount; gate recruiter visibility to `Open`.
- **`/ess` lifecycle controls — 3h** — hold/reopen/close/cancel actions in the req workspace, role-gated.
- **Tests — 4h** — illegal transition rejected · hold cascades + reopen restores · positions ≤ headcount · non-Open hidden. **(≈20h)**
**Test cases:** illegal transition rejected · hold cascades + reopen restores · positions ≤ headcount · non-Open hidden from sourcing · cancelled terminal.

## HIRE-9 · Candidate database & sourcing (M2)
**SSOT:** `hire-recruitment` §3.2 · **Points:** 8
**Description:** Single candidate database with duplicate check, candidate↔requisition M:N linking, source channel + sub-field, recruiter ownership, and submission-date tracking.
**Acceptance Criteria:**
1. Candidate created once; phone 10-digit normalized, email validated; both nullable for internally-sourced.
2. Duplicate check on email + phone, **12-month lookback**; override requires justification (audited).
3. Candidate linked to ≥1 requisitions, unique per `(candidate, req)`.
4. Source = channel + `sub_value`; ownership (recruiter) separate from source.
5. Per-req status starts `Sourced`; link carries `application_date`, `resume_shared_to_client_date`.
6. Candidate resume stored via the document backbone.
7. `is_flagged` surfaces on duplicate-check hits.
8. Owner reassignment by `ta_lead`.
9. `current_city` uses the single shared geography reference.
10. Create/link/reassign audited; lists filter by req/owner/status/source.
**Tasks:**
- **Candidate + link models + migration — 6h** — `hire_candidates` + `hire_candidate_requisitions`; indexes (email, phone, req+status, owner+status); uniqueness on `(candidate, req)`.
- **Duplicate-check + override service — 5h** — Email+phone 12-month lookback; block without override; justified override path (audited); surface `is_flagged` hits.
- **Sourcing + linking service/API — 5h** — Create candidate, link to req(s), set source channel + `sub_value` and owner; reassign owner (ta_lead); stamp submission dates.
- **`/ess` candidate + sourcing UI — 6h** — candidate create/edit, link-to-req, per-req pipeline entry, owner/source capture.
- **Tests — 5h** — duplicate blocked then allowed with justification · internally-sourced null contacts accepted · candidate↔req uniqueness · owner ≠ source · cross-tenant 404. **(≈27h)**
**Test cases:** duplicate blocked then allowed with justification · internally-sourced null contacts accepted · candidate↔req uniqueness · owner ≠ source · flagged surfaces on dup-check · cross-tenant 404.

## HIRE-10 · Candidate Screening (M3)
**SSOT:** `hire-recruitment` §3.3 · **Points:** 3
**Description:** Recruiter validation before formal interviews/client submission — eligibility check, 1–5 score, structured outcome with reason masters, and req-hold handling.
**Acceptance Criteria:**
1. Screening recorded only against a candidate↔requisition link.
2. Eligibility computed vs req: skills, experience, budget vs expected CTC, notice vs target joining, location/shift.
3. Score validated to 1–5.
4. Confirmed CTC/notice/availability captured.
5. Outcome ∈ {Screened–Shortlisted, Rejected, Not Reachable, Not Interested, On Hold — Requirement}.
6. Rejection requires a Rejection Reason master value.
7. Free-text `remarks` preserved.
8. Shortlist advances candidate↔req to `In Interview`.
9. Req on hold → screening `On Hold — Requirement`, auto-release on reopen.
10. Create/update recorded as activity + audit.
**Tasks:**
- **Screening model + migration — 3h** — `hire_screenings` (link, date, screened_by, score 1–5, confirmed CTC/notice/availability, outcome, reason_id, remarks); FK to candidate_requisition.
- **Screening + eligibility service — 5h** — Record screening; compute eligibility signals vs req (skills/exp/budget vs expected CTC/notice vs target join/location-shift); enforce reason-on-reject; shortlist advances status; reuse reason masters (HIRE-3).
- **Req-hold interaction — 2h** — On req hold mark in-flight screening `On Hold — Requirement`; auto-release on reopen (idempotent).
- **`/ess` screening UI — 5h** — Screening form (score, confirmed fields, outcome+reason, remarks) within the candidate pipeline.
- **Tests — 4h** — reject without reason → error · shortlist advances · req hold → On Hold, reopen restores · eligibility mismatch surfaced · cross-tenant 404. **(≈19h)**
**Test cases:** valid screening saves score + confirmed fields · reject without reason → validation error · shortlist advances · req hold → On Hold, reopen restores · budget-vs-CTC mismatch surfaced · cross-tenant 404.

## HIRE-11 · Interview Round Execution (M4)
**SSOT:** `hire-recruitment` §3.4 · **Points:** 8
**Description:** Executes the round plan one record per round; the Conductor unifies both streams and the first Client round derives "Submitted to Client". Captures outcomes, two feedback channels, ratings, reschedule history, VMS submission.
**Acceptance Criteria:**
1. Rounds instantiated from the round plan; unique `(link, sequence)`.
2. Conductor Internal → internal user; Client → SPOC panel with `client_feedback_date`.
3. Each round captures schedule, mode (+link/venue), interviewer(s), rating, feedback.
4. Outcomes: Cleared (auto-advance), Rejected (+reason), Hold (+reason, follow-up, reminders), No Show, Rescheduled (history kept).
5. First Client-conductor round marks `Submitted to Client` + stamps `resume_shared_to_client_date` — derived.
6. External VMS submission recorded with reference + date.
7. Two feedback channels per round (panel/client + candidate-experience).
8. Final round Cleared makes candidate selection-eligible.
9. Statuses: Scheduled → In Progress → Cleared/Rejected/Hold/No Show/Rescheduled (+ Awaiting Schedule).
10. Internal-vs-Client rejection ratio derivable; all actions audited.
**Tasks:**
- **Interview-round model + migration — 4h** — `hire_interview_rounds` (all §3.4 fields) + unique `(link, sequence)` + reschedule history.
- **Round execution service — 6h** — Instantiate from plan; record outcomes (auto-advance on Cleared, reason on Reject, follow-up on Hold, keep reschedule history); conductor-aware interviewer assignment (internal user vs client SPOC/panel).
- **Submitted-to-Client derivation + external portal — 4h** — Stamp Submitted-to-Client + `resume_shared_to_client_date` on the first client-conductor round; record VMS submission reference/date.
- **Two-channel feedback + hold reminders — 3h** — Capture panel/client + candidate-experience feedback; schedule hold follow-up reminders.
- **`/ess` interview UI (recruiter schedule + interviewer feedback) — 6h** — Schedule view; interviewer assigned-rounds/feedback capture.
- **Tests — 5h** — cleared auto-advances · rejected requires reason; hold sets follow-up · first client round derives Submitted-to-Client · reschedule keeps history · rejection ratio correct. **(≈28h)**
**Test cases:** cleared auto-advances; final cleared → selection-eligible · rejected requires reason; hold sets follow-up · first client round derives Submitted-to-Client · reschedule keeps history · rejection ratio correct · VMS recorded · cross-tenant 404.

## HIRE-12 · Selection (M5)
**SSOT:** `hire-recruitment` §3.5 · **Points:** 5
**Description:** Formal selection after final round cleared — recommendation + recommended comp vs budget, configured approval, vacancy decrement, candidate → Offer. Post-selection decline is the Offer Declined path.
**Acceptance Criteria:**
1. Selection allowed only when the final round is `Cleared`.
2. Captures justification + recommended compensation vs budget.
3. Approval per workflow: internal = HM + HR; client = client confirmation (date + SPOC).
4. Status flow: Recommended → Pending Approval → Approved → Selected (+ Not Approved).
5. On approval, vacancy `positions_filled` decremented.
6. On approval, candidate↔req moves to `Offer`.
7. Not Approved exits without altering interview history.
8. Post-selection decline → `Offer Declined` (own path), never interview rejection.
9. Authority: internal = Hiring Manager; client = client confirmation via Account Manager.
10. Selection + approval recorded as activity + audit.
**Tasks:**
- **Selection model + migration — 3h** — `hire_selections` (link, justification, recommended comp, budget, workflow ref, internal HM/HR approvers, client confirmation date+SPOC, status).
- **Selection + approval service — 5h** — Gate on final-round-cleared; record recommendation; run approval workflow (internal HM+HR; client confirmation); on approval decrement vacancy + move candidate to Offer.
- **Decline-after-selection path — 2h** — Route post-selection candidate decline to `Offer Declined` (distinct from interview rejection).
- **`/ess` selection UI — 4h** — Recommendation + approval; client confirmation capture.
- **Tests — 4h** — blocked until final round cleared · approval decrements vacancy + moves to Offer · not-approved exits cleanly · post-selection decline → Offer Declined. **(≈18h)**
**Test cases:** blocked until final round cleared · approval decrements vacancy + moves to Offer · not-approved exits cleanly · post-selection decline → Offer Declined · client-stream requires client confirmation · cross-tenant 404.

## HIRE-13 · Offer Management (M6)
**SSOT:** `hire-recruitment` §3.6 · **Points:** 5
**Description:** Compensation finalization, offer-letter generation, acceptance tracking — versioned offers, two amounts for contract models, approval-before-release, auto-expiry, and the M7 handoff on acceptance.
**Acceptance Criteria:**
1. Offer built from the letter-template variant for the employee category.
2. Versioned — revisions create versions (1..N) with reason; unique `(link, version)`.
3. Contract models store candidate compensation + client billing rate separately.
4. Approval required before release.
5. Expiry auto-set on release (configurable, default 7 days).
6. Status flow: Draft → Pending Approval → Released → Accepted/Declined(+reason)/Expired/Revised.
7. Acceptance triggers Pre-Joining (M7) (creates onboarding case).
8. Decline records a structured Offer Decline Reason; renegotiation via new version.
9. Responding to an expired offer is rejected.
10. All actions recorded as activity + audit.
**Tasks:**
- **Offer model + versioning + migration — 4h** — `hire_offers` (version 1..N, template, candidate_comp, client_billing_rate, joining_date, expiry, status, revision/decline reason); unique `(link, version)`.
- **Offer lifecycle service — 6h** — Build from category template; approve → release; auto-expiry (default 7d); revise → new version; record accept/decline+reason; acceptance creates the onboarding case (M7 handoff).
- **Two-amount handling — 2h** — Store candidate compensation and client billing rate separately for contract models (never conflated).
- **`/ess` offer UI — 5h** — build/approve/release/revise/respond + version history.
- **Tests — 4h** — approval before release · auto-expire · revision versions · decline reason ≠ interview rejection · acceptance triggers M7 · two amounts separate. **(≈21h)**
**Test cases:** approval before release · auto-expire · revision versions w/ reason · decline reason ≠ interview rejection · expired-offer response → conflict · acceptance triggers M7 · two amounts separate · cross-tenant 404.

---

# EPIC HIRE-ONB — Onboarding (M7–M12)

## HIRE-14 · Onboarding Case + Pre-Joining / BGV (M7)
**SSOT:** `hire-onboarding` §3.1–3.2 · **Points:** 5
**Description:** Opens the onboarding case from an accepted offer, derives FULL/LIGHT track, generates the category checklist, confirms joining date, runs vendor-agnostic BGV, and handles deferral/withdrawal with reminders.
**Acceptance Criteria:**
1. Case created only from an Accepted offer; one case per offer (unique `offer_id`).
2. Track derived: FULL (our payroll) vs LIGHT (client payroll/commission) from category.
3. Category checklist auto-generated on start.
4. Joining date confirmed on pre-joining.
5. BGV initiated where applicable; vendor/TAT/integration are config.
6. Engagement reminders D-7/D-3/D-1; stakeholder notifications.
7. Deferral records a new date (history kept).
8. Offer Withdrawn handled with a reason.
9. Statuses: Initiated → BGV In Progress → Ready to Join (+ Deferred, Withdrawn).
10. Case + pre-joining actions audited.
**Tasks:**
- **Onboarding-case + prejoining models + migration — 3h** — `hire_onboarding_cases` (offer unique, category, track, employee_id, status) + `hire_prejoining`.
- **Case bootstrap from accepted offer — 4h** — `startOnboardingCase` derives track (full/light) + category, generates the checklist; only from an accepted offer.
- **Pre-joining + BGV service — 5h** — Confirm joining date; initiate/track BGV (vendor/TAT/integration config-driven); deferral + offer-withdrawn (reason); D-7/D-3/D-1 reminders + stakeholder notifications.
- **`/ess` pre-joining UI — 5h** — case overview, joining date, BGV status, defer/withdraw.
- **Tests — 4h** — case only from accepted offer; one per offer · track derived · checklist generated · defer/withdraw handled. **(≈21h)**
**Test cases:** case only from accepted offer; one per offer · track derived (FULL/LIGHT) · checklist generated · BGV transitions · defer records new date · withdrawn requires reason · cross-tenant 404.

## HIRE-15 · Documentation (M8)
**SSOT:** `hire-onboarding` §3.3 · **Points:** 5
**Description:** Matrix-driven document collection + verification — checklist from the category matrix, validated/versioned uploads via the document backbone, mandatory docs gating completion.
**Acceptance Criteria:**
1. Checklist generated from the matrix for the case category.
2. Only `mandatory` (+ `per_client` → mandatory) gate completion.
3. Validation: PAN `AAAAA9999A`; Aadhaar 12-digit text; bank where integrated.
4. Files via document backbone; this table holds metadata + verification state.
5. Resubmissions versioned; prior versions archived (read-only).
6. Workflow: Pending Upload → Submitted → Under Verification → Approved/Rejected(resubmit).
7. Verifier captured on approve/reject; rejection carries remark.
8. Missing-mandatory-doc alerts until all approved.
9. Matrix changes additive — no retro-invalidation of approved docs.
10. Upload/verify audited; docs trace to candidate via case.
**Tasks:**
- **Onboarding-document model + migration — 3h** — `hire_onboarding_documents` (case, type, requirement_level from matrix, doc_ref, version, verification_status, verifier, remark); unique `(case, type, version)`.
- **Checklist generation + matrix integration — 4h** — Build the checklist from the HIRE-5 matrix for the case category; resolve `per_client`; mandatory items gate completion.
- **Upload + validation + versioned resubmission — 5h** — PAN/Aadhaar/bank validation; resubmission creates a new version + archives prior (read-only); missing-doc alerts.
- **Verification workflow — 3h** — submit → under verification → approved/rejected(resubmit); capture verifier + remark; audited.
- **`/ess` documentation UI — 5h** — checklist, upload, verify/reject, version history.
- **Tests — 5h** — checklist matches matrix · format validation · resubmission versions+archives · mandatory gates completion · additive change keeps approved valid. **(≈25h)**
**Test cases:** checklist matches matrix · format validation rejects malformed · resubmission versions + archives prior · mandatory gates completion · additive matrix change keeps approved valid · cross-tenant 404.

## HIRE-16 · Joining (M9)
**SSOT:** `hire-onboarding` §3.4 · **Points:** 8
**Description:** Creates/transitions the canonical `employees` record exactly once, generates letters, triggers payroll + commission fee + guarantee clock, and handles no-show.
**Acceptance Criteria:**
1. Joining recorded once per onboarding case (unique per case).
2. Creates/transitions the `employees` record **exactly once**; stores `employee_id`.
3. Category letters generated (appointment/contract/internship).
4. NDA + policy acknowledgements captured digitally.
5. Payroll enrollment triggered for internal/on-roll categories only.
6. Client placements record client-issued employee ID + email when provided.
7. Joining raises the placement fee event for Commission Placement (idempotent).
8. Replacement-guarantee clock starts at joining for commission placements.
9. No Show within grace (default 3d) voids joining + routes downstream.
10. Statuses: Pending → Joined (+ No Show, Deferred, Cancelled); audited.
**Tasks:**
- **Joining model + migration — 3h** — `hire_joinings` (case, employee_id, date, letters, NDA/policy ack, payroll_triggered, client-issued id/email, placement_fee_event_id, guarantee_start, no_show_grace, status); unique per case.
- **Employees handoff service — 5h** — `recordJoining` creates/transitions the canonical `employees` record **exactly once**; store `employee_id` on the case; record client-issued id/email for client placements.
- **Triggers: payroll + commission fee + guarantee clock — 4h** — Trigger payroll enrollment for on-roll categories; raise the placement fee event for commission (idempotent); start the replacement-guarantee clock.
- **Letters + acknowledgements + no-show — 4h** — Generate category letters; capture NDA + policy ack; no-show within grace (default 3d) voids joining + routes downstream.
- **`/ess` joining UI — 4h** — record joining, letters, acknowledgements, no-show.
- **Tests — 5h** — employees record once · payroll only for on-roll · commission fee once · no-show voids · guarantee clock starts. **(≈25h)**
**Test cases:** employees record created once · payroll only for on-roll · commission fee once (idempotent) · no-show voids + routes · guarantee clock starts · client-issued id/email recorded · cross-tenant 404.

## HIRE-17 · Induction + Asset Allocation (M10/M11)
**SSOT:** `hire-onboarding` §3.5–3.6 · **Points:** 5
**Description:** Schedules/tracks induction and provisions assets for everyone on our payroll, each asset carrying `Provided By: Agency|Client` which drives exit-recovery responsibility.
**Acceptance Criteria:**
1. Induction tracked across HR/functional/compliance with attendance + feedback.
2. Required internal/on-roll; optional per client agreement for contractors.
3. Induction statuses: Scheduled → In Progress → Completed (+ Pending).
4. Asset allocation applies to everyone on our payroll (incl. contractors at client).
5. Every asset record carries `Provided By: Agency|Client`; mixed allowed.
6. Agency → issue/track via asset-management + bind de-provision to offboarding.
7. Client → record-only; recovery is client's responsibility.
8. Provisioning checklist from Asset & Access masters with acknowledgement.
9. Asset statuses: Requested → Approved → Provisioned → Allocated → Acknowledged.
10. Induction + asset actions audited.
**Tasks:**
- **Induction + asset models + migration — 4h** — `hire_inductions` (type, schedule, attendance, feedback, status); `hire_asset_allocations` (type, provided_by, asset_ref, issued/ack, status).
- **Induction service — 3h** — Schedule/track HR/functional/compliance induction with attendance + feedback; required for internal/on-roll, optional for contractors.
- **Asset provisioning service — 5h** — request→approve→provision→allocate→acknowledge; record `provided_by`; agency-provided links asset-management + binds de-provision to offboarding; client-provided = record-only.
- **`/ess` induction + assets UI — 5h** — schedule induction; asset checklist + acknowledgement.
- **Tests — 4h** — induction required on-roll/optional contractor · `provided_by` drives recovery · agency assets bind to offboarding · client assets record-only. **(≈21h)**
**Test cases:** induction required on-roll/optional contractor · `provided_by` drives recovery · agency assets bind to offboarding · client assets record-only · acknowledgement captured · cross-tenant 404.

## HIRE-18 · Onboarding Completion Gate (M12)
**SSOT:** `hire-onboarding` §3.7 · **Points:** 3
**Description:** Closure gate that evaluates all applicable criteria, requires manager/SPOC confirmation + HR closure, and blocks closure until satisfied; LIGHT track needs only joining confirmation.
**Acceptance Criteria:**
1. Gate evaluates all applicable criteria.
2. All mandatory documents approved.
3. Joined.
4. Induction complete (where applicable).
5. Assets/access acknowledged.
6. Manager (or client SPOC) confirmation.
7. HR closure.
8. Cannot reach Completed/Closed until all applicable criteria pass.
9. LIGHT track requires only joining confirmation.
10. Statuses: In Progress → Pending Activities → Completed → Closed; audited.
**Tasks:**
- **Completion model + migration — 2h** — `hire_onboarding_completions` (criteria flags, status).
- **Completion-gate evaluation service — 5h** — Evaluate all applicable criteria (mandatory docs, joined, induction where applicable, assets acknowledged, manager/SPOC confirmed, HR closed); block close until satisfied; LIGHT track needs only joining confirmation.
- **Manager/SPOC confirmation + HR closure — 3h** — `confirmManagerOrSpoc` (ESS touchpoint) + `closeOnboarding`; audited.
- **`/ess` completion UI — 4h** — gate checklist, confirmations, close.
- **Tests — 4h** — gate blocks until criteria pass · manager/SPOC + HR closure mandatory · LIGHT closes on joining confirmation. **(≈18h)**
**Test cases:** gate blocks until criteria pass · manager/SPOC + HR closure mandatory · LIGHT closes on joining confirmation · pending criterion keeps Pending Activities · cross-tenant 404.

---

# EPIC HIRE-CON — Contracts (M13–M15)

## HIRE-19 · Placement + Contract Management (M13)
**SSOT:** `hire-contracts` §3.1–3.2 · **Points:** 8
**Description:** Creates the placement (type = commercial model, immutable) and manages the agency-payroll contract lifecycle (terms, versioned extensions, hold, LWD, terminate) driving monthly billing and alerts.
**Acceptance Criteria:**
1. Placement created once per joined offer; `placement_type` immutable.
2. Placement links employee, client, case; carries guarantee fields + commission split.
3. Contract only for Models B/C; commission placements never get a contract.
4. Contract carries client billing rate, candidate cost, overhead %, conversion clause, `billing_cycle_day`.
5. Active contract drives the monthly billing cycle.
6. Extensions create a new term version (history kept); window recalculated only if clause says.
7. LWD recorded; may differ from contract end (early exit → pro-rata).
8. Statuses: Active → Extended → On Hold → Conversion In Progress → Completed (+ Terminated).
9. D-30 window alert + D-45/D-15 contract-end alerts.
10. Placement/contract/term changes audited.
**Tasks:**
- **Placement + contract + term models + migration — 5h** — `hire_placements` (offer unique, type, guarantee, commission split), `hire_contracts` (rates, conversion clause, billing_cycle_day, current_term), `hire_contract_terms` (versions).
- **Placement creation service — 3h** — `createPlacement` from joining; `placement_type` = commercial model (immutable); link employee/client.
- **Contract lifecycle service — 5h** — Create (Models B/C only); extend (new term version, history kept); hold; record LWD; terminate; drive monthly-billing eligibility.
- **Window/end alerts — 4h** — Compute conversion-window remaining; D-30 window-expiry alert; D-45/D-15 contract-end alerts.
- **`/ess` contract UI — 5h** — list/detail with terms; extend/hold/terminate.
- **Tests — 5h** — placement once; type immutable · contract only B/C · extension versions + continues billing · alerts fire. **(≈27h)**
**Test cases:** placement once; type immutable · contract only B/C · extension versions + continues billing · window recalculates only when clause says · LWD ≠ end → pro-rata · alerts fire · cross-tenant 404.

## HIRE-20 · Conversion (M14)
**SSOT:** `hire-contracts` §3.3 · **Points:** 5
**Description:** Executes the conversion clause — within window → fee + invoice + close + re-categorize; outside → record, stop billing, no fee — and generates the Conversion Confirmation Letter.
**Acceptance Criteria:**
1. Initiated only on contracts with `conversion_eligible = Y`.
2. Computes within/outside window from notification date vs window end (term or fixed days).
3. Within → conversion fee event (flat or % annual CTC) → invoice (M17).
4. On payment + transition (within), contract closes + person re-categorized.
5. Outside → recorded, billing stops at transition, no fee event.
6. Conversion Confirmation Letter generated for every conversion.
7. One active conversion per contract (unique); history via status.
8. Statuses: Notified → Fee Assessed (Within/Outside) → Invoice Raised (if within) → Transitioned → Closed.
9. Outside-window history preserved for analytics.
10. Conversion actions audited; initiation = `account_manager`.
**Tasks:**
- **Conversion model + migration — 3h** — `hire_conversion_events` (contract, notified_date, window_end, within_window, fee_event_id nullable, fee computed, transition_date, new_payroll_relationship, letter, status); unique per contract.
- **Window computation + fee assessment — 5h** — Eligible-only initiation; compute within/outside window; within → conversion fee event + invoice; outside → record, no fee, stop billing at transition.
- **Transition + re-categorization — 4h** — On payment+transition (within) / transition (outside), close contract and re-categorize the person (client/internal payroll); generate Conversion Confirmation Letter.
- **`/ess` conversion UI — 4h** — initiate / assess / transition / letter.
- **Tests — 4h** — eligible-only · within → fee+invoice · outside → no fee + stop billing · transition closes + re-categorizes · letter generated. **(≈20h)**
**Test cases:** initiation rejected when not eligible · within → fee + invoice · outside → no fee + billing stops · transition closes + re-categorizes · letter generated · cross-tenant 404.

## HIRE-21 · Offboarding (M15)
**SSOT:** `hire-contracts` §3.4 · **Points:** 5
**Description:** Exit for any reason — LWD → agency-only asset return → access de-provision (bound to M11) → final settlement (pro-rata) → exit interview — with the absconding flag and replacement-guarantee breach handling.
**Acceptance Criteria:**
1. Initiated from any Offboarding Reason, each with its downstream behavior.
2. One offboarding per placement (unique).
3. LWD confirmed.
4. Asset return covers **agency-provided only**; client-provided = client's recovery.
5. Access de-provisioning bound to M11 allocation items.
6. Final settlement / final invoice (pro-rata for contracts on early exit).
7. Exit interview where applicable.
8. Absconding: no-contact protocol, recovery escalation, **dup-check-visible flag**.
9. Replacement-guarantee breach (in-period exit) raises finance replacement outcome.
10. Statuses: Initiated → In Progress → Pending Clearance → Completed; blocked before clearance; audited.
**Tasks:**
- **Offboarding model + migration — 3h** — `hire_offboardings` (placement, contract nullable, reason, LWD, asset-return checklist, deprovision, final invoice, settlement, exit interview, absconding flag, status); unique per placement.
- **Trigger + flow service — 5h** — Initiate from any reason; LWD → asset return (agency-only) → de-provision (bound to M11) → final settlement (pro-rata for contracts) → exit interview.
- **Absconding + replacement-guarantee — 4h** — Absconding sets the dup-check-visible flag + escalates asset recovery; in-period exit raises the replacement-guarantee outcome (credit/free replacement).
- **`/ess` offboarding UI — 4h** — initiate, checklist, settlement, complete.
- **Tests — 4h** — agency-only asset return · absconding flag visible on dup-check · replacement-guarantee credit · completion blocked until clearance. **(≈20h)**
**Test cases:** agency-only asset return · absconding flag visible on dup-check · replacement-guarantee credit/free-replacement · completion blocked until clearance · de-provision bound to M11 · cross-tenant 404.

---

# EPIC HIRE-FIN — Finance (M16–M17)

## HIRE-22 · Fee Engine + Billing Configuration (M16)
**SSOT:** `hire-finance` §3.1, §4–5 · **Points:** 8
**Description:** Every billable moment becomes exactly one idempotent fee event — five calculators, billing-config resolution (defaults + overrides), and the scheduled billing cycle for active contracts.
**Acceptance Criteria:**
1. Every billable moment → exactly one fee event (idempotent via key / billing-run ledger).
2. Placement fee on Joined (commission); basis % annual CTC or flat.
3. Monthly margin on billing cycle for active contracts; rate − cost (− overhead %); pro-rata partial months.
4. On-hold contracts skipped in the billing run.
5. Conversion fee only for within-window conversions.
6. Management fee = fixed per resource per cycle (open scope).
7. Replacement guarantee on in-period exit → credit, never a receivable.
8. Billing config resolves defaults + overrides without mutating client config.
9. Re-running a trigger does not duplicate (idempotent no-op).
10. Fee events tenant-scoped, finance-gated, audited.
**Tasks:**
- **Fee-event + billing-run models + migration — 4h** — `hire_fee_events` (type, refs, period, basis, amount, status, idempotency_key) + `hire_billing_runs` (idempotent per contract+period).
- **Fee calculators — 6h** — placement, monthly margin (rate−cost−overhead, pro-rata), conversion, management, replacement-guarantee credit; each idempotent.
- **Billing-config resolution + scheduled run — 5h** — `resolveBillingConfig` (client defaults + req/contract overrides, no config mutation); `runBillingCycle` generating margin/management events for active contracts (skip on-hold).
- **`/ess` fee-events UI — 4h** — list/detail, finance-gated.
- **Tests — 5h** — one idempotent event per moment · margin pro-rata + on-hold skipped · conversion only within window · replacement = credit · overrides don't mutate config. **(≈24h)**
**Test cases:** one idempotent event per moment · margin pro-rated + on-hold skipped · conversion fee only within window · replacement = credit · overrides don't mutate config · cross-tenant 404.

## HIRE-23 · Invoicing + Tax + Segregation of Duties (M17)
**SSOT:** `hire-finance` §3.2, §4–5 · **Points:** 8
**Description:** Builds invoices from fee events with GST/TDS, approval-before-dispatch behind the SoD gate, dual-owned by `finance`/`tenant_admin`.
**Acceptance Criteria:**
1. Invoices built from ≥1 fee events; one fee event = one invoice line.
2. Approval required before dispatch.
3. GST: CGST/SGST intra-state vs IGST inter-state by client state.
4. TDS deducted by client tracked against receivable.
5. Invoice number per configured series; due date from client payment terms.
6. Statuses: Draft → Approved → Dispatched → Partially Paid → Paid (+ Overdue, Disputed, Credit Note Issued).
7. Approval + dispatch behind a separate configurable **SoD** gate (creator ≠ approver).
8. Dual-owned: `finance` (`/ess`) OR `tenant_admin` (`/app`), identical rule.
9. Invoicing a fee event already on another invoice → conflict.
10. Invoice actions audited; management read-only.
**Tasks:**
- **Invoice + line models + migration — 4h** — `hire_invoices` (number series, dates, subtotal, GST split, TDS, total, balance, status, approver, dispatched_at) + `hire_invoice_lines` (fee_event unique per line).
- **Invoice build + tax computation — 5h** — `createInvoiceFromFeeEvents` (one line per event); `computeInvoiceTax` (CGST/SGST intra vs IGST inter by client state; TDS per section against receivable).
- **Approval/dispatch with SoD gate — 4h** — Approve + dispatch behind a separate configurable gate (creator ≠ approver); status transitions; audited.
- **`/ess` + `/app` invoices UI — 5h** — list/detail, approve/dispatch (dual-owned finance/tenant_admin, SoD enforced).
- **Tests — 5h** — one line per fee event · GST intra/inter correct · TDS tracked · unapproved can't dispatch · creator can't self-approve+dispatch. **(≈23h)**
**Test cases:** one line per fee event · GST intra/inter correct · TDS tracked · unapproved can't dispatch · creator can't self-approve+dispatch · fee event already invoiced → conflict · dual-owned both roles · cross-tenant 404.

## HIRE-24 · Payments + Credit Notes + Aging (M17)
**SSOT:** `hire-finance` §3.3–3.4 · **Points:** 5
**Status (reviewed 2026-07-14):** Operational
**Operational note:** Implemented and live-verified end to end. Payments, credit notes, aging buckets, due-date alerts, +30-day overdue escalation, finance-role/tenant-admin gating, SoD on payment recording, UI notification visibility, and daily Vercel cron scheduling are in place. Scheduler path: `/api/internal/hire/finance/notifications` via `vercel.json`.
**Description:** Records payments (partial supported), issues credit notes against original invoices, and surfaces aging with due/overdue alerts.
**Acceptance Criteria:**
1. Payments recorded (mode, date, amount, reference); partial supported.
2. Partial reduces balance; Partially Paid → Paid at zero balance.
3. Payment exceeding balance rejected.
4. TDS withheld captured per payment.
5. Credit note references the original invoice.
6. Credit note adjusts balance/receivable.
7. Aging report: outstanding by due bucket.
8. Overdue alert at due date; escalation at +30 days.
9. Payment/credit-note actions finance-gated + audited.
10. Dual-owned (`finance` OR `tenant_admin`); tenant-scoped.
**Tasks:**
- **Payment + credit-note models + migration — 3h** — `hire_payments` (mode, amount, date, ref, tds_withheld) + `hire_credit_notes` (original_invoice, reason, amount, status).
- **Payment recording service — 4h** — `recordPayment` (partial supported; reduce balance; reject over-balance; Partially Paid → Paid).
- **Credit notes + aging/alerts — 4h** — `issueCreditNote` referencing the original (disputes/early-termination/replacement); aging report; due/overdue (+30d) alerts.
- **`/ess` + `/app` payments UI — 4h** — payments + credit notes, finance-gated.
- **Tests — 4h** — partial reduces balance · over-balance rejected · credit note references original + adjusts · due/overdue alerts. **(≈19h)**
**Test cases:** partial reduces balance + transitions · over-balance rejected · credit note references original + adjusts · TDS captured · aging buckets correct · due/+30d alerts · cross-tenant 404.

---

# EPIC HIRE-XC — Cross-cutting

## HIRE-25 · Notifications & SLA
**SSOT:** `hire` §7 · **Points:** 5
**Status (reviewed 2026-07-14):** Operational
**Status note:** Hire notification preferences, optional email delivery, tenant-admin timing controls, and daily scheduler wiring are now operational. Requisition/interview/offer/joining/contract/conversion/finance reminders all run through the shared notifications stack with non-blocking delivery and configurable timing stored per tenant.
**Description:** Wires hire events to the notifications module via a dedicated category, with admin-configurable SLA timers and reminder schedules, all non-blocking.
**Acceptance Criteria:**
1. Hire notification category registered in `notification-preferences`.
2. Events for: req approved/hold, first-submission SLA, interview, hold follow-up, offer expiry, joining, conversion window, contract end, invoice due/overdue, replacement-guarantee breach.
3. SLA timings admin-configurable with defaults.
4. Reminders: D-7/D-3/D-1, D-30 (conversion), D-45/D-15 (contract end), due + 30d (invoice).
5. First-submission SLA: alert if no profile shared within N days (default 4; escalation 8).
6. Delivery via notifications module; channel via preferences.
7. Side effects **non-blocking** — failure logged, never corrupts the primary write.
8. Reminders recompute on relevant state change.
9. Mandatory in-app respected; optional email per config.
10. Dispatch attempts logged/observable.
**Tasks:**
- **Hire notification category + event payloads — 4h** — Register the hire category in `notification-preferences`; define event payloads for all §7 events (req approved/hold, submission SLA, interview, offer expiry, joining, conversion window, contract end, invoice due/overdue, guarantee breach).
- **SLA timers + scheduler — 5h** — Configurable SLA timings (defaults); schedule reminders (D-7/D-3/D-1, D-30, D-45/D-15, +30d); recompute on state change.
- **Non-blocking dispatch integration — 3h** — Route events via the notifications module; failures non-blocking (logged), never corrupt the primary write.
- **Tests — 4h** — events fire on triggers · SLA reminders schedule + escalate · delivery failure doesn't roll back. **(≈16h)**
**Test cases:** each event fires on trigger · SLA reminders schedule + escalate (first-submission N=4, esc=8) · reschedule/reopen recomputes timers · delivery failure doesn't roll back · channel via preferences.

## HIRE-26 · Reports & Dashboards
**SSOT:** `hire` §8 · **Points:** 8
**Status (reviewed 2026-07-14):** Partial
**Status note:** `/app/hire/reports` now covers funnel, time metrics, rejection/source analytics, contract book, finance breakdowns, requisition health, role-scoped visibility, and audited/rate-limited CSV exports. Remaining gap: the backlog asks for ESS personal/team report surfacing as well, and that dedicated ESS reporting surface is not built yet.
**Description:** Tenant-scoped, role-gated hiring/contract/finance reporting — funnel, time metrics, rejection/source analytics, contract book, finance aging/revenue, requisition health — with sensitive exports audited/rate-limited.
**Acceptance Criteria:**
1. Pipeline funnel per req/client/recruiter with stage conversion %.
2. Time metrics: time-to-screen/submit (vs SLA)/offer/join.
3. Rejection analytics by structured reason incl. round-level.
4. Recruiter productivity + source-channel effectiveness.
5. Internal-vs-Client rejection ratio.
6. Contract book: active, margin run-rate, nearing end, conversion windows.
7. Finance: fee vs invoiced vs collected; aging; TDS reconciliation; revenue by client/model.
8. Requisition health: open vs filled, aging, on-hold with parked candidates.
9. Role-scoped — ESS personal/team, `/app` tenant-wide.
10. Sensitive/individual exports audited + rate-limited.
**Tasks:**
- **Pipeline + time-metric reports — 6h** — Funnel per req/client/recruiter with stage conversion %; time-to-screen/submit/offer/join.
- **Rejection + source + screening-filter analytics — 5h** — Rejection by structured reason incl. round-level; recruiter productivity + source effectiveness; internal-vs-client rejection ratio.
- **Contract + finance + req-health reports — 6h** — Contract book; finance (fee vs invoiced vs collected, aging, TDS, revenue by client/model); requisition health.
- **Role-scoped surfacing + sensitive-export gating — 4h** — ESS role-scoped reports; `/app` tenant-wide + sensitive exports (audited, rate-limited).
- **Tests — 5h** — funnel math · rejection round-level · finance aging · role-scoping · sensitive export audited. **(≈26h)**
**Test cases:** funnel + conversion math · rejection round-level · finance aging + revenue by client/model · role-scoping · sensitive export audited + rate-limited.

---

## Summary
| Epic | Stories | Points | Build est. |
|---|---|---|---|
| HIRE-FND Foundation | HIRE-1, 2 | 10 | ~55h |
| HIRE-MST Masters | HIRE-3, 4, 5 | 19 | ~78h |
| HIRE-REC Recruitment | HIRE-6 → 13 | 47 | ~186h |
| HIRE-ONB Onboarding | HIRE-14 → 18 | 24 | ~110h |
| HIRE-CON Contracts | HIRE-19 → 21 | 18 | ~67h |
| HIRE-FIN Finance | HIRE-22 → 24 | 21 | ~66h |
| HIRE-XC Cross-cutting | HIRE-25, 26 | 13 | ~42h |
| **Total** | **26 stories** | **~152 pts** | **~604h** |

Estimates are build-only (exclude QA/PM/review overhead). Every story references its SSOT section and inherits the §0A invariants.
