# SSOT - hire Module (Program Overview)
## Status: Active

**Module:** `hire` (program overview / family spine)
**Project:** UJustGrow
**Source PRD:** `D:\documents\HRMS\HRMS_Hire_Model_PRD_v4.pdf` (HRMS Hire Model — Product Requirements v4.0, Unified Pipeline Model)
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_auth-session.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_job-titles.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_hr-documents.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_notification-preferences.md`, `04_PRD.md`, `03_TECH_STACK.md`, `03B_CROSS_CUTTING.md`, `06_DEV_STANDARDS.md`

## 0. SSOT Family Index
This module is documented as a focused family. This file is the program spine; each sub-SSOT is the implementation contract for its area.

- `module/ssot/05_SSOT_hire.md` — this overview: shared concepts, roles, panel ownership, cross-module flow, notifications, reports, NFR, adjustments, open decisions, phases.
- `module/ssot/05_SSOT_hire-masters.md` — Client entity + children and all independent masters; workforce classification axes; reason masters; document matrix; letter/asset/fee/tax reference data.
- `module/ssot/05_SSOT_hire-recruitment.md` — Hiring pipeline M1–M6 (Requirement → Sourcing → Screening → Interview → Selection → Offer).
- `module/ssot/05_SSOT_hire-onboarding.md` — Onboarding M7–M12 (Pre-Joining → Documentation → Joining → Induction → Asset Allocation → Completion).
- `module/ssot/05_SSOT_hire-contracts.md` — Workforce lifecycle M13–M15 (Contract → Conversion → Offboarding).
- `module/ssot/05_SSOT_hire-finance.md` — Finance M16–M17 (Fee Engine & Billing Configuration → Invoicing & Payments).

## 0A. Invariants (apply to EVERY hire story)
These are the load-bearing rules of the hire module. Treat this as a shared Definition-of-Done: every `HIRE-*` story and PR must preserve all of them, so individual stories do not need to restate them.

1. **One candidate database; candidate↔requisition is M:N** (a candidate can run against many reqs; per-req state lives on the link). — `hire-recruitment` §3.2
2. **Client children always live under the client** (locations, SPOCs, billing config, round config) — never flat masters; a req only uses its own client's children. — `hire-masters` §2
3. **Employee category is derived** from `payroll_relationship × commercial_model` — never free-set. — §3.7 / `hire-masters` §3.5
4. **Conversion fee applies only within the configured window** (Model C); outside the window = no fee. — §3.6 / `hire-contracts` §3.3
5. **Every billable moment becomes exactly one idempotent fee event** (no duplicates per trigger). — `hire-finance` §2/§5
6. **Finance approval/dispatch obey segregation of duties** — a separate configurable gate, not auto-granted by `finance` or `tenant_admin`. — `hire-finance` §5 / §4
7. **All data is tenant-scoped and audited** — `tenant_id` from server context; cross-tenant access → 404; sensitive actions audited; soft-delete only. — `03B` / §9
8. **"Submitted to Client" is derived** from the first Client-conductor round — never a manually managed status. — `hire-recruitment` §3.4
9. **Onboarding track (FULL vs LIGHT) is driven by payroll relationship**, not hiring stream. — `hire-onboarding` §1
10. **Joining creates/transitions the canonical `employees` record exactly once** (the handoff boundary; hire never duplicates the post-join person). — `hire-onboarding` §3.4 / §6
11. **One pipeline serves both streams** — stream/commercial differences are conditional fields, not separate flows. — `hire-recruitment` §2
12. **Candidate history is immutable** — corrections via new versions, never destructive edits. — §9
13. **ESS-primary, functional-role gated**; client management and finance operations are dual-owned (`role` OR `tenant_admin`); the panel is never the authorization source. — §4 / §4A

## 1. Purpose
This module adds tenant-scoped hiring, onboarding, contract lifecycle, and placement finance to UJustGrow for a software-services organization that hires both for its own teams (internal hiring) and for client requirements as a consultancy/staffing practice (external hiring).

It is the **Hire** pillar of the platform's **Hire → Work → Grow → Exit** lifecycle.

It owns:
- the unified hiring pipeline shared by internal and external streams
- requisitions (internal vacancy build path and external engagement-acceptance path) and their round plans
- the single candidate database and candidate↔requisition links
- screening, interview round execution, selection, and offer lifecycle
- onboarding orchestration (pre-joining, documentation, joining, induction, asset allocation, completion)
- placement records and the commercial model attached to each placement
- agency-payroll contract lifecycle, conversion (Model C), and offboarding for hire-owned deployments
- the fee engine (fee events) and client invoicing/payments for external placements
- hire-specific master data and the Client entity with its children
- hiring/contract/finance reporting and SLA-driven notifications

It does not own:
- Firebase identity verification or app session issuance (`auth-session`)
- the canonical post-join workforce HR record (`employees`) — Hire transitions a candidate into an employee/contractor record at Joining, then `employees` owns it
- internal employee document storage backbone (`hr-documents` / `document-management`) — Hire orchestrates onboarding documents through that backbone
- the asset/inventory source of truth (`asset-management`) — Hire requests and tracks provisioning through it
- notification channel-routing policy itself (`notification-preferences`)
- internal payroll processing (future payroll module) — Hire triggers payroll enrollment as a downstream event
- SaaS subscription/tenant billing (`subscription-billing`) — client invoicing here is a distinct, hire-owned receivables subsystem

## 2. Locked Stack And Architecture Decisions
- Follows the locked UJustGrow stack: Next.js App Router, TypeScript, Prisma, PostgreSQL, Redis, Firebase Auth, REST route handlers.
- PostgreSQL is the durable source of truth for clients, requisitions, candidates, interviews, offers, placements, contracts, fee events, invoices, and payments.
- Redis may be used for cache, idempotency, rate limits, lightweight locks, and SLA/reminder scheduling support.
- APIs follow the project convention under `/api/v1/hire/...`.
- Business writes flow through route handlers or server actions to services, then repositories. Client components may provide optimistic UI, but privileged writes remain server-owned.
- Every tenant-owned table includes `tenant_id`, sourced from verified server-side tenant/session context and never from the request body.
- Cross-tenant resource access returns `404`, not `403`.
- Hire functional capabilities are enforced in the service layer based on resolved functional-role assignments, never by trusting which panel made the request.

## 3. Core Concepts
These concepts are shared across the whole family and must be implemented consistently.

### 3.1 One Pipeline For All Hiring
There is ONE pipeline for every hire. The flow differs only at three points:
- the **beginning** — how a requirement becomes final (internal build vs external engagement acceptance);
- **inside interviews** — who conducts each round (Internal vs Client);
- **after the offer** — what activates next (full onboarding vs light placement track, plus finance for external placements).
Everything else (screens, data, recruiter experience) is identical for both streams.

### 3.2 The Three-Phase Flow
- **Phase 1 — Requirement (differentiated):** Internal = department raises need → vacancy template (designation, JD, budget, headcount) → internal approval chain → requirement FINAL. External = requirement arrives ready-made from the client; the internal step is ENGAGEMENT ACCEPTANCE (confirm commercial model, rates, conversion clause, account owner).
- **Phase 2 — Pipeline (100% same):** Sourcing → Screening → Interview → Selection → Offer. The only variation is the interview ROUND PLAN (count and conductor split).
- **Phase 3 — Post-Offer (driven by PAYROLL):** On our payroll → FULL onboarding. On client payroll (commission placement) → LIGHT track (joining confirmation as fee trigger + replacement-guarantee clock; client owns the rest). Finance activates for all external placements.

### 3.3 Interview Round Conductor — the unifying concept
Every requisition carries a ROUND PLAN: an ordered list of interview rounds, each with one property — **Conductor: Internal or Client**.
- Internal requisition: all rounds Internal; selection authority = Hiring Manager.
- External requisition: first rounds Internal (our screening filter), remaining rounds Client; selection authority = Client.
- Round count and split vary per client and per role — defined in Client Round Configuration, adjustable per requisition.
- The first round whose conductor is Client = the **"Submitted to Client"** moment. It is **derived from the round plan**, never a separately managed status.
- Built-in quality metric: rejection ratio in Internal rounds vs Client rounds measures screening-filter effectiveness.

### 3.4 The Three Hiring Configurations
| Configuration | Phase 1 Requirement | Phase 2 Pipeline | Phase 3 Onboarding | Phase 3 Finance |
|---|---|---|---|---|
| Internal Hire | Vacancy template + internal approval | Same | Full (ours) | None |
| Contract / On-Roll | From client + engagement acceptance | Same | Full (ours; on our payroll; asset provider may be us or client) | Monthly margin + conversion tracking |
| Commission Placement | From client + engagement acceptance | Same | Light (joining confirmation only) | One-time placement fee |

Note: Contract and On-Roll candidates are external placements but sit on OUR payroll — so they get FULL onboarding AND finance. **The onboarding switch is payroll, not hiring stream.**

### 3.5 Commercial Models (External)
- **A. Commission Placement:** candidate joins the client's payroll directly; agency role ends at successful joining (plus replacement guarantee). Revenue = one-time placement fee (% of annual CTC or flat).
- **B. Contract (Agency Payroll):** candidate stays on agency payroll, deployed at client; client pays a monthly rate; agency pays the candidate. Revenue = monthly margin (client rate − candidate cost).
- **C. Contract with Conversion Clause:** same as B, but the client may absorb the candidate onto their payroll; whether a conversion fee is payable depends on WHEN conversion happens (see 3.6).

### 3.6 The Conversion Rule (Model C) — core business logic
The conversion window is **configurable per contract** (not a fixed number of days).
- **Conversion WITHIN window:** conversion fee owed → system calculates it, raises the invoice automatically, closes the contract, records the conversion.
- **Conversion AFTER window:** no fee (margin already earned); system records conversion for history, stops billing from the transition date, raises no fee invoice.
- **No conversion:** contract runs its term and ends (offboarding) or is extended (new term version, billing continues).
Contract carries: `conversion_eligible` (Y/N), `window_basis` (Contract Term / Fixed Days), `window_days`, `fee_basis` (Flat / % of Annual CTC), `fee_value`. The system computes days-remaining and alerts the account owner 30 days before window expiry (revenue-protection alert).

### 3.7 Workforce Classification — two independent dimensions
Both axes are set on the requisition and carried to placement:
- **Payroll Relationship — whose payroll the person is on:** `internal` (our payroll, our work) · `agency_payroll_at_client` (our payroll, deployed at client) · `client_payroll` (placed directly at client).
- **Commercial Model — how the agency earns:** `none` (internal hire) · `commission_placement` · `contract_margin` · `contract_plus_conversion` · `management_fee` (managed on-roll).
- **Employee Category for onboarding** is **derived from the combination** — e.g. `internal + none` = full onboarding; `client_payroll + commission_placement` = placement track only; `agency_payroll_at_client + contract_margin` = contractor track + contract modules.

## 4. Roles And Authorization
System-level roles remain the existing UJustGrow roles: `platform_admin`, `tenant_admin`, `employee`.

Hire introduces **module-scoped functional roles** layered on tenant membership. These are NOT new system identity roles; they are hire-module capability assignments resolved in the service layer (the same layering pattern used by project roles in `scrum-task-management`).

Functional roles (from PRD §7):
- `recruiter`
- `ta_lead`
- `hiring_manager`
- `account_manager`
- `hr_manager`
- `finance`
- `hire_admin`
- `management`

Permission matrix (capability summary; enforced at service/data level):

| Functional role | Can do | Cannot do |
|---|---|---|
| `recruiter` | create/edit own candidates, schedule rounds, record outcomes, submit to client | approve reqs/offers; see finance |
| `ta_lead` | all recruiter actions across team; reassign ownership; req creation | final offer approval; invoicing |
| `hiring_manager` | raise internal reqs; interview; selection recommendation | edit candidates; finance |
| `account_manager` | client reqs; SPOC management; submissions; conversion initiation | invoice approval |
| `hr_manager` | approvals per workflow; onboarding oversight; document verification; offboarding | invoice dispatch |
| `finance` | fee-event review; invoice lifecycle; payments; credit notes | pipeline edits |
| `hire_admin` | masters & configuration; workflows; templates; users | — |
| `management` | all dashboards & reports; final approvals where configured | operational edits |

Authorization rules:
- The hire functional roles are the **primary operating capability**. The hire team are employees who do their work in ESS, gated by their functional-role assignment — the same way `scrum-task-management` project roles gate `/ess/projects`.
- `tenant_admin` is a **governance + override** role, not the default day-to-day operator: it may view and govern all hire data for oversight, access correction, admin override, configuration, and the dual-owned actions defined in §4A.
- An `employee` gains hire capability only through an explicit functional-role assignment; a normal employee with no hire role sees no hire surfaces.
- Functional capability is additive to tenant membership; a Firebase-authenticated user without valid tenant membership gets no access.
- Approval chains reference functional roles; the final approval-hierarchy configuration is an open decision (see §12).
- **Dual-owned capabilities** — client management and finance operations — resolve as "functional role **OR** `tenant_admin`" in the service layer; both portals call the same service and produce the same audit trail (see §4A).
- **Segregation of duties (finance):** invoice approval and dispatch are a **separately configurable governance gate**, not automatically granted by holding the `finance` role or by `tenant_admin` access. A single actor must not be able to create, approve, dispatch, and record payment on the same invoice unless explicitly configured.

## 4A. Workspace And Panel Ownership
UJustGrow has one tenant URL with a tenant-admin/governance workspace (`/app`) and an employee work workspace (`/ess`). The `/app` vs `/ess` boundary is defined by **system role** (`tenant_admin` vs `employee`), not by "back-office vs self-service". Because the hire team are employees, hire follows the `scrum-task-management` precedent: **ESS is the primary operational workspace, gated by functional role; `/app` holds configuration and tenant-admin governance.**

- **Primary panel is `/ess/hire/...`.** All day-to-day hiring, onboarding, contract, and finance operations are performed here by employees holding the relevant functional role (recruiter, ta_lead, hiring_manager, account_manager, hr_manager, finance, management). A normal employee with no hire role sees no hire navigation.
- **Tenant portal `/app/hire/...`** holds structural masters & configuration (`hire_admin`), tenant hiring policy and approval-chain config, tenant-wide oversight dashboards, access correction, admin override, archival, audit-log review, and sensitive exports (`tenant_admin`).
- **Dual-owned areas** are operable from BOTH portals: **client management** (`account_manager` in `/ess` OR `tenant_admin` in `/app`) and **finance operations** (`finance` in `/ess` OR `tenant_admin` in `/app`). The service layer authorizes "functional role OR `tenant_admin`"; finance approval/dispatch remains a separate governance gate (segregation of duties).
- `platform_admin` does not operate tenant hiring; it only governs tenant provisioning and (later) module availability/licensing.
- Shared APIs serve both panels; functional-role capabilities behave identically regardless of which panel issued the request. Every handler resolves session context and calls service-level authorization — the panel is never trusted as the authorization source.
- Navigation shows hire entries only when the user holds the required functional-role assignment (ESS) or the required tenant role (`/app`).
- Candidates and client SPOCs have no portal in v1 (external; no tenant identity).

Panel route plan (high level; detailed surfaces live in each sub-SSOT):

| Capability | `/ess/hire` (primary — functional role) | `/app/hire` (governance / config) |
|---|---|---|
| Requisitions M1 | full create/manage by role (recruiter, ta_lead, account_manager); hiring_manager raises internal reqs | tenant-wide oversight, access correction, archival |
| Candidates & sourcing M2 | full (recruiter, ta_lead) | oversight + correction |
| Screening M3 | full (recruiter) | oversight |
| Interviews M4 | full scheduling & outcomes (recruiter); assigned rounds + feedback (interviewer) | oversight |
| Selection M5 | full (hiring_manager + hr_manager) | oversight + correction |
| Offers M6 | full (ta_lead, hr_manager); approval per workflow | approval-chain config; oversight |
| Onboarding M7–M12 | full (hr_manager; manager confirmation step) | oversight + correction |
| Contracts/Conversion/Offboarding M13–M15 | full (account_manager, hr_manager) | oversight + correction |
| Client management | yes — `account_manager` | yes — `tenant_admin` (**dual-owned**) |
| Finance ops M16–M17 | yes — `finance` | yes — `tenant_admin` (**dual-owned**); approval/dispatch = separate gate |
| Structural masters & configuration | — | `hire_admin` only |
| Hiring policy, audit, archival, sensitive exports | — | `tenant_admin` |
| Reports & dashboards | role-scoped personal/team | tenant-wide & sensitive |

## 5. Module Map (M1–M17)
| Module | Area | SSOT |
|---|---|---|
| M1 Requirement (Manpower Request) | Recruitment | `05_SSOT_hire-recruitment.md` |
| M2 Recruitment & Sourcing | Recruitment | `05_SSOT_hire-recruitment.md` |
| M3 Screening | Recruitment | `05_SSOT_hire-recruitment.md` |
| M4 Interview Management | Recruitment | `05_SSOT_hire-recruitment.md` |
| M5 Selection | Recruitment | `05_SSOT_hire-recruitment.md` |
| M6 Offer Management | Recruitment | `05_SSOT_hire-recruitment.md` |
| M7 Pre-Joining | Onboarding | `05_SSOT_hire-onboarding.md` |
| M8 Documentation | Onboarding | `05_SSOT_hire-onboarding.md` |
| M9 Joining | Onboarding | `05_SSOT_hire-onboarding.md` |
| M10 Induction | Onboarding | `05_SSOT_hire-onboarding.md` |
| M11 System & Asset Allocation | Onboarding | `05_SSOT_hire-onboarding.md` |
| M12 Onboarding Completion | Onboarding | `05_SSOT_hire-onboarding.md` |
| M13 Contract Management | Lifecycle | `05_SSOT_hire-contracts.md` |
| M14 Conversion | Lifecycle | `05_SSOT_hire-contracts.md` |
| M15 Offboarding | Lifecycle | `05_SSOT_hire-contracts.md` |
| M16 Fee Engine & Billing Configuration | Finance | `05_SSOT_hire-finance.md` |
| M17 Invoicing & Payments | Finance | `05_SSOT_hire-finance.md` |

## 6. Cross-Module Data Flow
The canonical chain (entities defined in the sub-SSOTs):

`Client → Requisition (+ Round Plan, + Skills) → Candidate (linked via candidate_requisition) → Interview Round Records → Selection → Offer (versioned) → Placement (commercial model) → [Contract for Models B/C → Conversion Event] → Offboarding`, with `Placement / Contract / Conversion → Fee Event → Invoice → Payment`.

Key derivation and handoff rules:
- "Submitted to Client" is derived from the first Client-conductor round, not stored as a manual status.
- Employee Category is derived from `payroll_relationship` × `commercial_model` and drives the onboarding track and document matrix.
- **Joining (M9) is the handoff point to `employees`:** on our payroll, Joining creates/transitions the canonical employee/contractor record owned by the `employees` module; Hire retains the candidate→placement history and links to the created employee record.
- Joining is the fee trigger for Commission Placement (raises a fee event in M16).
- Every billable moment becomes a fee event; invoices are built from fee events.
- Requisition `Hold` cascades to in-flight candidates (`On Hold — Requirement`) and auto-releases on reopen; this is not a rejection.

## 7. Notifications & SLA Rules
Delivered through the `notifications` module and routed via `notification-preferences` (proposed hire category, e.g. `hiring_management`). SLA timings are admin-configurable (defaults shown):

| Event | Notify | Rule |
|---|---|---|
| Req approved / put on hold | Owner + team | Immediate |
| First submission SLA | Recruiter, TA Lead | Alert if no profile shared within N days of req open (N per client, default 4; escalation default 8) |
| Interview scheduled / outcome | Panel, candidate (configurable), recruiter | Immediate |
| Hold follow-up | Owner / panel | On follow-up date; repeat per reason master cadence |
| Offer expiry | Candidate, stakeholders | D-7 / D-3 / D-1 |
| Joining reminders | Candidate, stakeholders | D-7 / D-3 / D-1 |
| Conversion window closing | Account Manager, Management | D-30 before window end (revenue protection) |
| Contract end approaching | Account Manager (and recruiter/HR) | D-45 / D-15 |
| Invoice due / overdue | Finance, Account Manager | Due date; +30 days escalation |
| Replacement guarantee breach | Account Manager, Finance | On exit within guarantee period |

Notification side effects must not corrupt the primary hire write if delivery fails (non-blocking with observable logging).

Note: the PRD §8 table extracted imperfectly from the source PDF (recipient column scrambled). The event list and timing rules above are reliable; the exact notify-recipient mapping per event should be confirmed against the original §8 table during implementation.

## 8. Reports & Dashboards
Tenant-scoped, role-gated; sensitive/individual-level exports require audit logging and stricter rate limits.
- Pipeline funnel per req/client/recruiter (sourced → screened → interviewed → submitted → selected → joined) with stage conversion %.
- Time metrics: time-to-screen, time-to-submit (vs SLA), time-to-offer, time-to-join.
- Rejection analytics by structured reason, including round-level breakdown (e.g. rejected at client round 2), derived from round records.
- Recruiter productivity and source-channel effectiveness (joins per channel, quality by channel).
- Internal-round vs Client-round rejection ratio (screening-filter effectiveness).
- Contract book: active contracts, monthly margin run-rate, contracts nearing end, conversion windows open/closing.
- Finance: fee events vs invoiced vs collected; aging; TDS reconciliation; revenue by client and by commercial model.
- Requisition health: open vs filled, aging reqs, on-hold reqs with parked candidates.

## 9. Non-Functional And Audit Requirements
- Full audit trail on every status change, approval, offer revision, contract amendment, and invoice action (who, when, before/after).
- PII protection: PAN/Aadhaar masked in UI by default, role-gated reveal, encrypted at rest. No protected attributes (age, etc.) in any reason or note field — enforced by the structured reason masters.
- Monetary values stored as INR numerics (monthly basis where the PRD specifies); display formatting is separate. (Multi-currency is a flagged future assumption.)
- All business dates evaluated consistently in the tenant default timezone (PRD's IST normalized to tenant timezone per `03B`).
- Soft-delete only; candidate history is immutable, with corrections via new versions.
- Configuration over code: rounds, fee rules, approval chains, SLAs, templates, and checklists are admin-configurable.
- Idempotency required for create/provisioning endpoints; rate limiting on report/export and file-upload endpoints.

## 10. Integration With Existing UJustGrow Modules
- `employees`: Joining transitions the person into the canonical employee/contractor record; Hire links to it and never duplicates the post-join HR record.
- `hr-documents` / `document-management`: onboarding document collection and verification use the document backbone; Hire owns the document-type × employee-category matrix and onboarding checklist orchestration.
- `asset-management`: provisioning/recovery use the asset source of truth; Hire records `provided_by` (Agency/Client) and binds de-provision triggers to offboarding.
- `notifications` / `notification-preferences`: all hire events route through the notification contracts and a hire notification category.
- `departments`, `job-titles`, `offices`: internal requisitions reference these tenant settings where applicable.
- future payroll module: Joining triggers payroll enrollment as a downstream event for on-our-payroll categories.
- `subscription-billing` is unrelated to client invoicing here; the hire finance subsystem is a distinct receivables ledger.

## 11. Accepted PRD→SSOT Adjustments
- Standalone PRD framing is normalized to tenant-scoped multi-tenancy: every table carries `tenant_id` from server context; cross-tenant access returns 404.
- PRD IST timezone is normalized to tenant default timezone per `03B`.
- The PRD's 8 functional roles become module-scoped functional-role assignments layered on `employee`/`tenant_admin`, not new system identity roles.
- "Joining creates an Employee/Contractor record" maps to a transition into the existing `employees` module record, not a parallel person table inside hire.
- Onboarding documents and assets are orchestrated through existing `hr-documents`/`document-management` and `asset-management`, with hire owning the matrices and checklists.
- Candidate portal / candidate login is out of scope in v1 (candidates are external, no tenant identity).
- External VMS/portal submission is recorded as data (date + reference) in v1; live API integrations are deferred (PRD §11 item 5).
- Monetary values remain INR per the PRD; multi-currency is an explicit future assumption.

## 12. Open Decisions (Configuration Inputs Needed)
From PRD §11, carried as open items:
1. Approval-chain levels and authorities per workflow — owner: Management.
2. Default conversion clause terms per client (window basis, fee basis/value) — owner: Commercial.
3. BGV vendor, check scope, and integration mode — owner: HR Operations.
4. GST treatment confirmation for each fee type; invoice series format — owner: Finance.
5. External portal (VMS-type) integrations: which clients, API vs manual — owner: Engineering + Account Managers.
6. Replacement-guarantee period default and per-client overrides — owner: Commercial.

Additional SSOT-level open items:
7. Whether `management_fee` (managed on-roll) is in v1 finance scope or deferred.
8. Whether candidate experience feedback is captured via internal entry only (v1) or a candidate link (later).
9. Whether multi-currency is required before first external client go-live.
10. Confirm the exact Appendix B document matrix (per-cell mandatory/optional/n-a/per-client values for all 14 document types across the three employee categories) against the original PRD — the source table did not extract cleanly and the baseline in `05_SSOT_hire-masters.md` §3.4 is a best-effort reconstruction. Owner: HR Operations.
11. Reconcile `hire_internal_departments` with the tenant `departments` module (reuse vs hire-local fallback) for internal-stream requisitions.

## 13. Development Phases
- **Phase 1 — Recruitment core:** masters + Client entity, requisitions (both paths) with round plans, candidate database and sourcing, screening, interviews, selection, offers. Panels: `/ess/hire` operational workspace (functional-role gated) as primary + `/app/hire` for structural config and tenant-admin governance.
- **Phase 2 — Onboarding:** pre-joining/BGV, documentation matrix, joining (with `employees` handoff and commission fee trigger), induction, asset allocation, completion gate.
- **Phase 3 — Contract lifecycle:** contract management, conversion engine (Model C), offboarding (including absconding path and duplicate-check flag).
- **Phase 4 — Finance:** fee engine and billing configuration, invoicing/payments with GST/TDS, credit notes, aging and revenue reporting.
- Cross-phase: notifications/SLA wiring, reports/dashboards, audit/PII hardening.

## 14. SSOT Rule
Hire code must remain tenant-scoped, functional-role-aware, and aligned with the locked UJustGrow stack. The PRD is the product input; this family of SSOTs is the development contract. Where the PRD and these SSOTs disagree, update the SSOT in the same change. The single-pipeline, round-conductor, payroll-driven-onboarding, and conversion-window rules are invariant and must be preserved exactly as defined here.
