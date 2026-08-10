# SSOT - hire-finance Module (M16–M17)
## Status: Active

**Module:** `hire-finance`
**Project:** UJustGrow
**Source PRD:** `HRMS Hire Model — Product Requirements v4.0` (§6 Finance Modules M16–M17; §1.5–1.6 commercial/conversion logic; §2.2 Fee Type & Tax masters)
**Depends On:** `module/ssot/05_SSOT_hire.md`, `module/ssot/05_SSOT_hire-masters.md`, `module/ssot/05_SSOT_hire-onboarding.md`, `module/ssot/05_SSOT_hire-contracts.md`, `module/ssot/05_SSOT_notifications.md`, `03B_CROSS_CUTTING.md`

## 1. Purpose
This module is the receivables/billing subsystem for external placements. Every billable moment in the hire model becomes a **fee event**; invoices are built from fee events. The fee engine is the bridge between operations and invoicing.

It owns:
- M16 Fee Engine & Billing Configuration — fee-event generation and calculation, billing configuration resolution
- M17 Invoicing & Payments — invoice lifecycle, tax (GST/TDS), payments, credit notes, aging

It does not own:
- the SaaS subscription/tenant billing (`subscription-billing`) — this is a distinct client-receivables ledger
- the operational triggers themselves (joining, billing cycle, conversion, exit) — those originate in onboarding/contracts; this module reacts to them
- fee-type and tax reference definitions (owned by `hire-masters`) — it consumes them

## 2. Locked v1 Rules
- Every billable event generates a fee event; invoices are built from one or many fee events.
- Defaults come from Client Billing Config; overridable per requisition/contract without mutating the client config.
- Monetary values are INR numerics (monthly basis where applicable); display formatting is separate. Multi-currency is a flagged future assumption.
- Tax is computed from the Tax master: GST with CGST/SGST vs IGST by client state; TDS deducted by client is tracked against the receivable.
- Payment terms (e.g. 15/30/45 days) are per client.
- Recruiter/partner commission split is recorded per placement for internal payout reporting (not part of client invoicing).
- Soft-delete only; fee events, invoices, payments, and credit notes are append-only; corrections via credit notes/new versions.
- Fee/invoice computation must be idempotent per trigger (no duplicate fee events for the same billable moment).

## 3. Data Ownership

Primary tables:
- `hire_fee_events`
- `hire_invoices`
- `hire_invoice_lines`
- `hire_payments`
- `hire_credit_notes`
- `hire_billing_runs` (idempotency ledger for monthly cycles)

### 3.1 Fee Events (`hire_fee_events`)
Fee event types and triggers/bases (fee-type definitions owned by `hire-masters`):
- **Placement Fee** — trigger: Joined (commission placement, from M9). Basis: % of annual CTC or flat, per client config.
- **Monthly Margin** — trigger: billing cycle date on an active contract (M13). Basis: client rate − candidate cost (− overhead % if configured). Pro-rata on partial months.
- **Conversion Fee** — trigger: conversion within window (M14). Basis: per clause (flat or % of annual CTC).
- **Management Fee** — trigger: billing cycle on a managed on-roll deployment. Basis: fixed per resource. (Scope per overview §12 open decision.)
- **Replacement Guarantee** — trigger: placed candidate exits within the guarantee period (configurable, default 90 days). Effect: free replacement requisition or credit note (a credit, not a receivable).

Minimum `hire_fee_events` fields: `id`, `tenant_id`, `fee_type_id`, `client_id`, `placement_id`, `contract_id` (nullable), `conversion_event_id` (nullable), `source_trigger` (`joining`/`billing_cycle`/`conversion`/`exit`), `period_start`, `period_end` (for margin/pro-rata), `basis` (`flat`/`percent_annual_ctc`/`margin`/`fixed_per_resource`), `computed_amount_inr`, `currency` (`INR`), `status` (`pending`/`invoiced`/`credited`/`void`), `idempotency_key`, `created_at`, `updated_at`.

### 3.2 Invoices (`hire_invoices`, `hire_invoice_lines`)
Invoices generated from fee events (one or many events per invoice), with an approval workflow before dispatch.

Minimum `hire_invoices` fields: `id`, `tenant_id`, `client_id`, `invoice_number` (per configured series), `invoice_date`, `due_date` (from client payment terms), `subtotal_inr`, `gst_split_kind` (`cgst_sgst`/`igst`), `cgst_inr`, `sgst_inr`, `igst_inr`, `tds_section`, `tds_amount_inr`, `total_inr`, `balance_inr`, `status`, `approved_by_membership_id`, `dispatched_at`, `created_at`, `updated_at`.

Minimum `hire_invoice_lines` fields: `id`, `tenant_id`, `invoice_id`, `fee_event_id`, `description`, `amount_inr`.

`hire_invoices` statuses: `Draft` → `Approved` → `Dispatched` → `Partially Paid` → `Paid`; plus `Overdue`, `Disputed`, `Credit Note Issued`.

### 3.3 Payments (`hire_payments`)
Minimum fields: `id`, `tenant_id`, `invoice_id`, `payment_mode_id` (master), `amount_inr`, `payment_date`, `reference`, `tds_withheld_inr`, `created_at`, `updated_at`. Partial payments supported; balance tracked on the invoice.

### 3.4 Credit Notes (`hire_credit_notes`)
Minimum fields: `id`, `tenant_id`, `client_id`, `original_invoice_id`, `reason` (dispute / early termination / replacement guarantee), `amount_inr`, `status`, `created_at`, `updated_at`.

### 3.5 Billing Runs (`hire_billing_runs`)
Idempotency ledger: one record per contract per billing period to guarantee idempotent monthly margin/management-fee generation. Minimum fields: `id`, `tenant_id`, `contract_id`, `period_start`, `period_end`, `fee_event_id`, `created_at`.

### 3.6 Required Indexes And Uniqueness
- unique `hire_fee_events(tenant_id, idempotency_key)`
- unique `hire_billing_runs(tenant_id, contract_id, period_start)` (one margin event per contract per period)
- unique `hire_invoices(tenant_id, invoice_number)`
- unique `hire_invoice_lines(tenant_id, invoice_id, fee_event_id)` (a fee event appears on one invoice line)
- index `hire_fee_events(tenant_id, status, client_id)`
- index `hire_invoices(tenant_id, status, due_date)` (aging/overdue)
- index `hire_payments(tenant_id, invoice_id, payment_date)`

## 4. Interface Contracts

Required fee-engine behaviors (M16):
- `raisePlacementFeeEvent(placementId, ctx)` (idempotent; from joining of a commission placement)
- `raiseMonthlyMarginEvent(contractId, period, ctx)` (idempotent per contract+period; pro-rata partial months)
- `raiseConversionFeeEvent(conversionId, ctx)` (only when within window)
- `raiseManagementFeeEvent(placementId, period, ctx)` (managed on-roll; per §12 open decision)
- `raiseReplacementGuaranteeCredit(placementId, input, ctx)` (credit/free-replacement on in-period exit)
- `resolveBillingConfig(clientId, requisitionId?, contractId?, ctx)` (defaults + overrides)
- `listFeeEvents(filters, ctx)`, `getFeeEvent(feeEventId, ctx)`
- `runBillingCycle(ctx)` (scheduled; generates margin/management events for active contracts)

Required invoicing/payment behaviors (M17):
- `createInvoiceFromFeeEvents(feeEventIds, ctx)`, `approveInvoice(invoiceId, ctx)`, `dispatchInvoice(invoiceId, ctx)`
- `computeInvoiceTax(invoiceId, ctx)` (GST CGST/SGST vs IGST by client state; TDS per section)
- `recordPayment(invoiceId, input, ctx)` (partial supported; updates balance)
- `issueCreditNote(invoiceId, input, ctx)` (references original invoice)
- `listInvoices(filters, ctx)`, `getInvoice(invoiceId, ctx)`, `getAgingReport(filters, ctx)`
- alerts: `runInvoiceDueAlerts(ctx)` (due date), `runInvoiceOverdueEscalation(ctx)` (+30 days)

HTTP surfaces (representative, `finance`-gated):
- `GET /api/v1/hire/fee-events`, `GET /api/v1/hire/fee-events/[feeEventId]`
- `POST /api/v1/hire/invoices` (from fee events), `PATCH /api/v1/hire/invoices/[invoiceId]`, `.../approve`, `.../dispatch`
- `POST /api/v1/hire/invoices/[invoiceId]/payments`
- `POST /api/v1/hire/invoices/[invoiceId]/credit-notes`
- `GET /api/v1/hire/finance/aging`, `GET /api/v1/hire/finance/revenue?by=client|model`

UI surfaces (dual-owned: `finance` in `/ess` OR `tenant_admin` in `/app`; see `05_SSOT_hire.md` §4A):
- `/ess/hire/finance` (`finance` role): `/ess/hire/finance/fee-events`, `/ess/hire/finance/invoices`, `/ess/hire/finance/invoices/[invoiceId]`, `/ess/hire/finance/payments`, `/ess/hire/finance/credit-notes`, `/ess/hire/finance/reports` (fee vs invoiced vs collected, aging, TDS reconciliation, revenue by client/model)
- `/app/hire/finance` (`tenant_admin`): the same surfaces for governance/correction, plus sensitive financial exports and invoice-series/tax governance
- management has read-only dashboard access in both panels
- **invoice approval and dispatch are a separate governance gate (segregation of duties)** — not auto-granted by holding `finance` or by `tenant_admin` access

## 5. Business Rules
- Every billable moment produces exactly one fee event (idempotent via `idempotency_key` / billing-run ledger); re-running a trigger must not duplicate.
- Placement fee triggers on Joined for commission placements; basis and value resolve from client billing config (overridable per requisition).
- Monthly margin triggers on the contract billing cycle for active contracts; basis = client rate − candidate cost (− overhead % if configured); partial months are pro-rated; `On Hold` contracts are skipped.
- Conversion fee is raised only for within-window conversions; outside-window conversions raise no fee event.
- Management fee (managed on-roll) is fixed per resource per cycle (subject to §12 scope decision).
- Replacement guarantee on in-period exit produces a credit (free replacement requisition or credit note), never a new receivable.
- Defaults come from Client Billing Config; per-requisition/contract overrides win without mutating the client config.
- Invoices are built from fee events and require approval before dispatch; one fee event maps to exactly one invoice line.
- Tax: GST is CGST/SGST for intra-state and IGST for inter-state by client state; TDS deducted by the client is tracked against the receivable balance.
- Payment terms set the due date from client config; partial payments are supported and reduce balance; overdue triggers alerts (due date) and escalation (+30 days).
- Credit notes reference the original invoice and are used for disputes/early termination/replacement guarantee.
- Recruiter/partner commission split is recorded per placement for internal payout reporting and is excluded from client invoice math.
- Finance operations are dual-owned: authorized as `finance` (in `/ess`) OR `tenant_admin` (in `/app`), enforced identically in the service layer regardless of panel. Pipeline-edit capability never grants finance access. Management has read-only dashboard access.
- Segregation of duties: invoice approval and dispatch are a separately configurable governance gate and are not auto-granted by holding `finance` or by `tenant_admin` access; the same actor must not create, approve, dispatch, and record payment on one invoice unless explicitly configured.
- Monetary fields are INR numerics; all amounts auditable with before/after on invoice actions.

## 6. Failure Cases
- cross-tenant fee-event/invoice/payment access → not found
- duplicate fee event for the same billable moment (same idempotency key / contract+period) → conflict (idempotent no-op or rejected)
- raising a conversion fee for an outside-window conversion → conflict
- raising monthly margin for a non-active / on-hold contract → conflict/skip
- invoicing a fee event already on another invoice → conflict
- dispatching an unapproved invoice → conflict
- recording a payment exceeding the invoice balance → validation error
- credit note without an original invoice reference → validation error
- finance action by an unauthorized functional role / pipeline edit attempted by finance → forbidden
- invalid GST/TDS computation due to missing tax-master config for client state → validation error

## 7. Audit Requirements
Audit events required for:
- fee event raised / voided (placement, margin, conversion, management, replacement)
- invoice created / approved / dispatched (before/after)
- invoice tax computed
- payment recorded (mode, amount, reference, TDS)
- credit note issued (referencing original invoice)
- billing-cycle run executed
- due/overdue alerts and escalations dispatched

## 8. Tests Required
- joining a commission placement raises exactly one placement fee event (idempotent on retry)
- monthly margin event is generated once per contract per period and is pro-rated for partial months
- on-hold contracts are skipped in the billing run
- conversion within window raises a conversion fee event; outside window raises none
- replacement-guarantee in-period exit produces a credit, not a receivable
- billing config defaults resolve and per-requisition/contract overrides win without mutating client config
- invoice is built from fee events with one line per event and requires approval before dispatch
- GST resolves to CGST/SGST intra-state and IGST inter-state by client state
- TDS is tracked against the receivable balance
- partial payments reduce balance and move invoice to Partially Paid, then Paid at zero balance
- payment exceeding balance is rejected
- credit note references the original invoice and adjusts balance
- due-date and +30-day overdue alerts dispatch correctly
- recruiter/partner commission split is recorded per placement and excluded from invoice totals
- finance role gating enforced; finance cannot edit pipeline; pipeline roles cannot dispatch invoices
- finance operations are authorized identically for `finance` (via `/ess`) and `tenant_admin` (via `/app`) — same service-layer rule, same audit trail
- invoice approval/dispatch requires the separate governance gate: a single actor cannot create, approve, dispatch, and record payment on the same invoice unless explicitly configured
- cross-tenant access returns not found

## 9. SSOT Rule
Finance code must treat every billable moment as a single idempotent fee event, build invoices from fee events with approval-before-dispatch, compute GST/TDS from the tax master by client state, support partial payments and credit notes referencing originals, and keep client receivables strictly separate from SaaS subscription billing. Conversion fees exist only within the configured window.
