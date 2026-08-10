# SSOT - hire-masters Module
## Status: Active

**Module:** `hire-masters`
**Project:** UJustGrow
**Source PRD:** `HRMS Hire Model — Product Requirements v4.0` (§2 Entity Model & Master Data; Appendix A Reason Masters; Appendix B Document Matrix)
**Depends On:** `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_job-titles.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
This module owns the reference data and the Client entity tree that the rest of the hire family depends on.

It owns:
- the Client entity and its children: client locations, client contacts (SPOCs), client billing configuration, client round configuration
- independent (parent-less) hire masters: geography (city), designation/role family, skill, internal department mapping, source channel, notice period, round type, interview mode, reason masters, document type, letter template, asset & access type, fee type, tax & payment reference
- the two workforce classification axes and the derived employee-category resolution table
- the document-type × employee-category mandatory/optional matrix (Appendix B)
- the structured reason vocabularies (Appendix A)

It does not own:
- requisitions, candidates, interviews, offers (see `05_SSOT_hire-recruitment.md`)
- fee calculation execution or invoicing (see `05_SSOT_hire-finance.md`) — it owns only the fee-type and tax reference definitions
- the canonical employee record (`employees`)

## 2. Locked v1 Rules
- The cardinal design rule: **masters that belong to a parent live under that parent.** Client-related data (locations, contacts, billing terms, round configuration) are children of the Client entity — never independent flat masters.
- Only genuinely shared, parent-less reference data remains an independent master.
- All masters are tenant-scoped (`tenant_id` on every table).
- Masters are admin-extendable (`hire_admin`); system-seeded values may be marked non-deletable but can be deactivated.
- Geography (city) is a single shared reference used by both candidate location and client locations — never duplicated.
- Reason masters are structured; free-text reasons are not allowed where a reason master exists. Neutral wording is mandatory; no protected attributes (age, health beyond an allowed availability reason, etc.) may appear.
- Configuration over code: round vocabulary, fee rules, templates, document matrix, and reason lists are data, not code constants.

## 3. Data Ownership

### 3.1 Client Entity And Children

Primary tables:
- `hire_clients`
- `hire_client_locations`
- `hire_client_contacts`
- `hire_client_billing_configs`
- `hire_client_round_configs`

Minimum `hire_clients` fields:
- `id`
- `tenant_id`
- `name`
- `code`
- `status` (`active`, `inactive`, `archived`)
- `gstin`
- `account_owner_membership_id`
- `is_internal_org` (true for the row representing the organization itself for internal reqs)
- `created_at`
- `updated_at`

Minimum `hire_client_locations` fields (`Client 1→N`):
- `id`, `tenant_id`, `client_id`
- `label`, `address`, `city_id` (→ geography), `status`
- `created_at`, `updated_at`

Minimum `hire_client_contacts` (SPOC) fields (`Client 1→N`):
- `id`, `tenant_id`, `client_id`
- `name`, `role_title`, `email`, `phone`, `is_primary`, `status`
- `created_at`, `updated_at`

Minimum `hire_client_billing_configs` fields (`Client 1→1`):
- `id`, `tenant_id`, `client_id`
- `default_commercial_model`
- `default_rate_basis`, `default_rate_value`
- `payment_terms_days` (e.g. 15/30/45)
- `conversion_default_eligible`, `conversion_default_window_basis`, `conversion_default_window_days`, `conversion_default_fee_basis`, `conversion_default_fee_value`
- `replacement_guarantee_days` (default 90)
- `overhead_percent` (optional, for margin computation)
- `gstin`
- `created_at`, `updated_at`

Minimum `hire_client_round_configs` fields (`Client 1→N`, optionally per role):
- `id`, `tenant_id`, `client_id`
- `role_family_id` (nullable — applies to all roles when null)
- `ordered_rounds` (ordered list; each entry: `round_type_id`, `conductor` = `internal`/`client`, `is_custom`, `custom_label`)
- `status`
- `created_at`, `updated_at`

### 3.2 Independent Masters

Primary tables:
- `hire_cities` (geography)
- `hire_designations` (designation / role family)
- `hire_skills`
- `hire_internal_departments`
- `hire_source_channels`
- `hire_notice_periods`
- `hire_round_types`
- `hire_interview_modes`
- `hire_reasons`
- `hire_document_types`
- `hire_letter_templates`
- `hire_asset_access_types`
- `hire_fee_types`
- `hire_tax_configs`
- `hire_payment_modes`

Master definitions and key values (each row: `id`, `tenant_id`, `status`, `created_at`, `updated_at` plus the fields below):

- **`hire_cities`** — `city`, `state`. Admin-extendable. Shared by candidate location and client locations.
- **`hire_designations`** — `code`, `role_family` (Developer, Architect, Analyst, QA, Lead, Ops, Recruiter, Manager, Executive, Healthcare Ops, Project Mgmt). Extendable. Used in requisitions and Req ID.
- **`hire_skills`** — `name`, `family`. Tagged N:N on requisitions and candidates. Seeded; admin-extendable.
- **`hire_internal_departments`** — `name` (Engineering, HR, TA, Finance, Operations, Sales, Marketing, Admin, IT). Internal hiring stream only. (May map to / reuse the `departments` module; see Business Rules.)
- **`hire_source_channels`** — `channel` (Job Board, Internal TA, Referral, Recruitment Agency, AI Matching Tool, Walk-in) + `sub_field_kind` (platform / referrer / agency / tool).
- **`hire_notice_periods`** — `label` (Immediate, 7 Days, 15 Days, 1 Month, 2 Months, 3 Months, Serving Notice, Other), `approx_days`.
- **`hire_round_types`** — global vocabulary: Internal Screening, L1, L2, L3, Client Round, Assessment/Test, Final Round. Clients extend via `hire_client_round_configs`.
- **`hire_interview_modes`** — `mode` (Telephonic, Video, In-Person, Online Test) + `extra_field_kind` (link / venue). Mode drives extra fields.
- **`hire_reasons`** — structured outcomes (see 3.3); `category`, `value`, `reason_kind` (`rejection`/`hold`/`offer_decline`/`offboarding`), `note_required`, `behavior_flags`.
- **`hire_document_types`** — 14 atomic onboarding document types, each with a per-employee-category requirement value (see 3.4); `name`, `validation_kind` (e.g. PAN/Aadhaar/bank), `supports_versions`. The 14 atomic types are: Resume, Photo, PAN, Aadhaar, Bank, Address Proof, Education Certificates, Experience Certificate, Relieving Letter, Payslips, Contract Agreement, Client NDA, BGV Consent, Passport. (Appendix B groups some of these for display — e.g. "Experience / Relieving / Payslips" and "Contract Agreement + Client NDA" — but the master enumerates them atomically.)
- **`hire_letter_templates`** — `type` (Offer, Appointment, Contract Agreement, NDA, Internship, Relieving/Experience, Conversion Confirmation), `category_variant`, `body_template`, `merge_fields`.
- **`hire_asset_access_types`** — `name` (Laptop/Desktop, ID Card, Access Card, SIM, Software License, Email/AD/SSO, Role-based apps), `default_provided_by` (nullable). Every issued asset records `provided_by` (Agency/Client).
- **`hire_fee_types`** — `type` (Placement Fee, Monthly Margin, Conversion Fee, Management Fee, Replacement Guarantee credit), `calc_rule_ref`. Calculation rules live in `05_SSOT_hire-finance.md`.
- **`hire_tax_configs`** — `state`, `gst_rate`, `gst_split_kind` (CGST/SGST vs IGST by state), `tds_section`, `tds_rate`.
- **`hire_payment_modes`** — `mode` (NEFT, RTGS, IMPS, UPI, Cheque).

### 3.3 Reason Masters (Appendix A — full lists, seeded)

Stored in `hire_reasons` keyed by `reason_kind`.

**Rejection Reasons** (neutral wording mandatory; no protected attributes). Note: the PRD §2.2 summary states "7 categories, 20 values", but Appendix A.1 enumerates **8 categories and 19 values** (listed below verbatim). This is a PRD-internal discrepancy — confirm the canonical count/list against the source before seeding; the enumeration below is the authoritative reconstruction from Appendix A.1:
- Compensation: `Budget Mismatch — Candidate Expectation High` (note: specify domain), `Budget Mismatch — Client Rate Rejection`.
- Skills: `Skill Gap — General` (note: not a candidate failure; auto-release on req reopen), `Skill Gap — Domain Specific`, `Wrong Role Match`.
- Experience: `Insufficient Experience`, `Overqualified`.
- Communication: `Communication Below Requirement`.
- Fit: `Culture / Values Misalignment`, `Professional Fit`.
- Availability: `Location Constraint`, `Shift / Work-Model Constraint`, `Notice Period Beyond Requirement`, `Personal Constraint (Health/Travel)`.
- Process: `No Show — Interview`, `No Show — Joining`, `Duplicate Candidate`.
- External: `Requirement On Hold`, `Accepted Competing Offer`.

**Hold Reasons:** `Awaiting Client Feedback` (auto-remind +3/+7d), `Requirement On Hold` (linked to req), `Panel Unavailable`, `Candidate Requested Time`, `Internal Decision Pending` (escalate +5d), `Rate Re-negotiation`.

**Offer Decline Reasons:** `Better Offer Elsewhere`, `Compensation Below Expectation`, `Location/Relocation`, `Shift/Work-Model Mismatch`, `Counter-offer Accepted`, `Personal/Family`, `Joining Date Conflict`, `Unreachable Post-Offer`.

**Offboarding Reasons** (each carries its own downstream behavior): `Contract End`, `Resignation`, `Termination — Performance`, `Termination — Conduct`, `Conversion to Client/Internal Payroll`, `Client Decision/Project End`, `Absconding`.

Reason behavior flags include at minimum: `auto_release_on_reopen` (skill-gap/hold-driven), `escalates`, `escalate_after_days`, `triggers_offboarding_path`, `flags_database_record` (absconding).

### 3.4 Document Matrix (Appendix B — document type × employee category)

`hire_document_types` carries a matrix per Employee Category with values `mandatory` / `optional` / `n/a` / `per_client_requirement`. Categories: `internal_on_roll`, `contractor`, `commission_placement`.

| Document | Internal / On-Roll | Contractor | Commission Placement |
|---|---|---|---|
| Resume | Mandatory | Mandatory | Mandatory |
| Photo | Mandatory | Mandatory | Mandatory |
| PAN | Mandatory | Mandatory | Mandatory |
| Aadhaar | Mandatory | Mandatory | Mandatory |
| Bank | Mandatory | Mandatory | Mandatory |
| Address Proof | Mandatory | Optional | Per client requirement |
| Education Certificates | Mandatory | Optional | Per client requirement |
| Experience / Relieving / Payslips | If role requires | Mandatory | Per client requirement |
| Contract Agreement + Client NDA | N/A | Mandatory | If role requires |
| BGV Consent | Mandatory | Mandatory | Per client requirement |
| Passport | If role requires | If role requires | If role requires |

The table above mirrors Appendix B's grouped presentation. The matrix is admin-configurable; it is the seed baseline only.

> **Source-fidelity caveat (must confirm before implementation):** Appendix B did not extract cleanly from the source PDF — its columns are misaligned in the machine-readable text. The atomic 14-type enumeration above is reliable, but several per-cell requirement values in this table are a best-effort reconstruction. The exact per-cell matrix (especially Address Proof, Education Certificates, Experience/Relieving/Payslips, and Contract Agreement/Client NDA across the three categories) must be confirmed against the original Appendix B document before seeding. Tracked as an open verification item in `05_SSOT_hire.md` §12.

Document validation: PAN format `AAAAA9999A`; Aadhaar 12-digit stored as text; bank verification where integration exists.

### 3.5 Workforce Classification & Employee-Category Resolution
The two axes (defined in `05_SSOT_hire.md` §3.7) are persisted on the requisition and carried to placement. Employee Category is a **derived** value, not free-set:
- `internal` + `none` → `internal_on_roll` (full onboarding).
- `client_payroll` + `commission_placement` → `commission_placement` (placement/light track).
- `agency_payroll_at_client` + `contract_margin` → `contractor` + contract modules.
- `agency_payroll_at_client` + `contract_plus_conversion` → `contractor` + contract + conversion modules.
- `internal`/`agency_payroll_at_client` + `management_fee` → managed on-roll (full onboarding; management fee billing) — scope per §12 open decision.

### 3.6 Required Indexes And Uniqueness
- unique `hire_clients(tenant_id, code)`
- unique `hire_cities(tenant_id, city, state)`
- unique `hire_skills(tenant_id, name)`
- unique `hire_designations(tenant_id, code)`
- unique `hire_document_types(tenant_id, name)`
- unique `hire_client_billing_configs(tenant_id, client_id)` (1→1)
- index `hire_client_locations(tenant_id, client_id)`, `hire_client_contacts(tenant_id, client_id)`, `hire_client_round_configs(tenant_id, client_id, role_family_id)`
- single internal-org client per tenant: unique `hire_clients(tenant_id, is_internal_org)` where `is_internal_org = true`

## 4. Interface Contracts

Required client behaviors:
- `createHireClient(input, ctx)`, `updateHireClient(clientId, input, ctx)`, `listHireClients(filters, ctx)`, `getHireClient(clientId, ctx)`, `archiveHireClient(clientId, ctx)`
- `addClientLocation(clientId, input, ctx)`, `updateClientLocation(locationId, input, ctx)`, `listClientLocations(clientId, ctx)`
- `addClientContact(clientId, input, ctx)`, `updateClientContact(contactId, input, ctx)`, `listClientContacts(clientId, ctx)`
- `upsertClientBillingConfig(clientId, input, ctx)`, `getClientBillingConfig(clientId, ctx)`
- `upsertClientRoundConfig(clientId, input, ctx)`, `listClientRoundConfigs(clientId, ctx)`
- `ensureInternalOrgClient(ctx)` (idempotent provisioning of the internal-org client row)

Required independent-master behaviors (generic CRUD per master, `hire_admin`-gated):
- `listMaster(masterKey, filters, ctx)`, `createMasterValue(masterKey, input, ctx)`, `updateMasterValue(masterKey, valueId, input, ctx)`, `deactivateMasterValue(masterKey, valueId, ctx)`
- `resolveEmployeeCategory(payrollRelationship, commercialModel, ctx)`
- `getDocumentMatrixForCategory(employeeCategory, ctx)`
- `listReasons(reasonKind, ctx)`

HTTP surfaces (representative):
- `GET/POST /api/v1/hire/clients`, `GET/PATCH /api/v1/hire/clients/[clientId]`
- `GET/POST /api/v1/hire/clients/[clientId]/locations`, `.../contacts`, `.../round-configs`
- `GET/PUT /api/v1/hire/clients/[clientId]/billing-config`
- `GET/POST/PATCH /api/v1/hire/masters/[masterKey]`
- `GET /api/v1/hire/masters/document-matrix`, `GET /api/v1/hire/masters/reasons?kind=...`

UI surfaces (see `05_SSOT_hire.md` §4A):
- **Client management is dual-owned** (`account_manager` in `/ess` OR `tenant_admin` in `/app`): `/ess/hire/clients`, `/ess/hire/clients/[clientId]` and `/app/hire/clients`, `/app/hire/clients/[clientId]` (locations, contacts, billing, round config tabs) — same service-layer authorization, same audit trail
- **Structural masters & configuration are `/app` only** (`hire_admin`): `/app/hire/settings/masters` (master management, reason masters, document matrix, fee types, templates, tax)

## 5. Business Rules
- A requisition's client location, SPOCs, and round config defaults must come from the requisition's own client only — never free-text and never another client's children.
- Internal requisitions reference the internal-org client row (`is_internal_org = true`); exactly one such row exists per tenant.
- `hire_internal_departments` should reconcile with the tenant `departments` module: if a tenant department catalog exists, internal-department selection references active `departments`; the hire master exists only as a fallback/extension and must be reconciled (see §12 open decision in overview).
- Geography city is shared: candidate `current_city` and client location `city_id` both reference `hire_cities`.
- Round configuration produces the default ordered round plan inherited by requisitions; per-requisition overrides are allowed and stored on the requisition, not back-written to the client config.
- Billing config provides commercial defaults; per-requisition/contract overrides win without mutating the client config.
- Reason masters are immutable in meaning once referenced by history; deactivating a reason hides it from new selection but preserves historical references.
- Seeded system masters may be deactivated but not hard-deleted; admin-added values may be deactivated.
- Document matrix changes are additive and must not retroactively invalidate already-approved onboarding documents.
- Monetary master fields (rates, fee values) are INR numerics; display formatting is separate.

## 6. Failure Cases
- cross-tenant client or master access → not found
- creating a second internal-org client for a tenant → conflict
- referencing a client child (location/SPOC/round config) from a different client → validation error
- duplicate client code / city / skill / designation within a tenant → conflict
- deleting a referenced master value → rejected (deactivate-only)
- free-text reason where a reason master is required → validation error
- protected-attribute content detected in a reason/note field → validation error
- invalid PAN/Aadhaar format at document-type validation → validation error

## 7. Audit Requirements
Audit events required for:
- client created / updated / archived
- client billing config changed (before/after)
- client round config changed
- master value created / updated / deactivated
- document matrix changed
- reason master changed

## 8. Tests Required
- internal-org client is provisioned idempotently and only once per tenant
- client child records cannot be attached to a different client
- requisition consuming client locations/SPOCs is restricted to its own client (contract verified at recruitment layer; master layer rejects cross-client linkage)
- geography city is shared between candidate and client location references
- employee-category resolution returns the correct category for each payroll×commercial combination
- document matrix returns correct mandatory/optional/n-a/per-client values per category
- reason lists return seeded Appendix A values by kind
- deactivating a referenced master preserves historical references and removes it from new selection
- duplicate client code/city/skill within a tenant is rejected
- client management is authorized identically for `account_manager` (via `/ess`) and `tenant_admin` (via `/app`); structural masters remain `hire_admin`/`/app` only
- cross-tenant master access returns not found
- PAN/Aadhaar validation rejects malformed values
- billing/round config overrides at requisition level do not mutate client config

## 9. SSOT Rule
Hire master data must remain tenant-scoped, parent-anchored (client children never become flat masters), structured (no free-text where a reason master exists), and admin-configurable. Employee category is always derived from the two classification axes and never free-set.
