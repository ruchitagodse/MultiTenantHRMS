# UJustGrow Hire Module — End-to-End Flow

> Aligned to the Hire SSOT family: `module/ssot/05_SSOT_hire.md` (overview),
> `-masters`, `-recruitment` (M1–M6), `-onboarding` (M7–M12), `-contracts` (M13–M15), `-finance` (M16–M17).
> Corrections vs the earlier draft: reject/decline paths now **dead-end (exit pipeline)** instead of flowing into onboarding;
> the internal approval chain is marked **configurable (open decision)**; offboarding lists **all triggers**, not just conversion.

## 1. Lifecycle Flow

```
                                HIRE MODULE
                                     │
                   ┌─────────────────┴─────────────────┐
                   ▼                                   ▼
            Internal Hiring                     External Hiring
            (own company needs)                 (client requirement)
                   │                                   │
          Department raises need              Client sends requirement
                   │                                   │
          Internal Approval Chain             Engagement Acceptance
          (CONFIGURABLE — e.g.                (commercial model, rate,
           HR → Finance → Manager;            conversion clause,
           authorities = open decision)        account owner)
                   │                                   │
                   └─────────────────┬─────────────────┘
                                     ▼
                            REQUISITION OPENED
                     (+ Round Plan — each round carries
                      Conductor = Internal or Client)
                                     │
                                     ▼
                            Candidate Sourcing
                  (Job Board · Internal TA · Referral · Agency ·
                          AI Matching · Walk-in)
                                     │
                                     ▼
                        Candidate Pool (single database,
                        candidate ↔ requisition is M:N)
                                     │
                                     ▼
                               Screening
                   (skills · CTC · notice · shift · location)
                                     │
              ┌──────────────────────┼──────────────────────┐
              ▼                      ▼                       ▼
        ✗ Rejected            ⏸ On Hold —              Shortlisted
        (exit pipeline,        Requirement                  │
         with reason)         (auto-release on              ▼
                               req reopen)              Interviews
                                                  (Internal rounds, then
                                                   Client rounds; the 1st
                                                   Client round = derived
                                                   "Submitted to Client")
                                                            │
                                  ┌─────────────────────────┼───────────┐
                                  ▼                         ▼           ▼
                            ✗ Rejected               ⏸ Hold / No Show  Cleared
                            (exit, with reason)       (follow-up /        │
                                                       reschedule)        ▼
                                                                      Selection
                                                              (Hiring Manager /
                                                               Client approval)
                                                                          │
                                            ┌─────────────────────────────┼──────────┐
                                            ▼                             ▼          ▼
                                      ✗ Not Approved               (approved →     Offer
                                      (exit)                        vacancy −1)      │
                                                          ┌──────────────┬──────────┼─────────┐
                                                          ▼              ▼          ▼         ▼
                                                    ✗ Declined     ✗ Expired   (Revise →   Accepted
                                                    (exit /         (exit)       new offer    │
                                                     renegotiate)                 version)    ▼
                                                                                       OFFER ACCEPTED
                                                                                              │
                                                                                              ▼
                                                                                     ONBOARDING TRACK
                                                                                  (switch = PAYROLL,
                                                                                   not hiring stream)
                                                          ┌───────────────────────────┴───────────────┐
                                                          ▼                                           ▼
                                                  FULL ONBOARDING                            LIGHT ONBOARDING
                                                  (on our payroll)                           (client payroll —
                                                          │                                   commission placement)
                                                  Pre-Joining (+ BGV)                                │
                                                          │                                  Joining Confirmation
                                                  Documentation (matrix                      (fee trigger) +
                                                   by employee category)                     Replacement-Guarantee
                                                          │                                   clock starts
                                                  Joining → Employee record                          │
                                                   created (employees module)                        │
                                                          │                                          │
                                                  Payroll Enrollment                                 │
                                                          │                                          │
                                                  Induction                                          │
                                                          │                                          │
                                                  Asset Allocation                                   │
                                                   (each asset: Provided By                          │
                                                    Agency | Client)                                 │
                                                          │                                          │
                                                  Onboarding Completion Gate                         │
                                                          │                                          │
                                                          └─────────────────┬────────────────────────┘
                                                                            ▼
                                                                        PLACEMENT
                                                          (placement_type = commercial model)
                                                                            │
                          ┌─────────────────────────────────┼─────────────────────────────────┐
                          ▼                                 ▼                                   ▼
                 Internal Employee                 Commission Placement                  Contractor
                 (internal + none)                 (client payroll —                     (agency payroll —
                          │                          one-time fee)                        Models B / C)
                          │                                                                     │
                          │                                                                     ▼
                          │                                                            CONTRACT MANAGEMENT
                          │                                                            Start / Extend / Hold
                          │                                                            (active contract → monthly margin)
                          │                                                                     │
                          │                                                                     ▼
                          │                                                            Conversion Eligible? (Model C)
                          │                                                                     │
                          │                                              ┌──────────────────────┴──────────────────────┐
                          │                                              ▼                                             ▼
                          │                                     Within Window                                 Outside Window
                          │                                     → Conversion Fee Raised                       → No Fee (margin
                          │                                       → invoice + close contract                    already earned),
                          │                                       → client absorbs employee                     stop billing at
                          │                                                                                     transition
                          │                                              └──────────────────────┬──────────────────────┘
                          │                                                                     │
                          └─────────────────────────────────┬─────────────────────────────────┘
                                                            ▼
                                                       OFFBOARDING
                          Triggered by: Contract End · Resignation · Termination (Performance/Conduct) ·
                          Conversion · Client Decision/Project End · Absconding
                                                            │
                                              Last Working Day confirmed
                                                            │
                                              Asset Recovery (AGENCY-provided only;
                                               client-provided = client's responsibility)
                                                            │
                                              Access De-provisioning
                                                            │
                                              Final Settlement (pro-rata for contracts)
                                                            │
                                              Exit Interview (where applicable)
                                                            │
                                                            ▼
                                                        COMPLETED
```

Legend: `✗` = terminal exit (leaves the pipeline) · `⏸` = pause/hold (re-enters on release/follow-up).

## 2. Finance Flow (runs in parallel — external placements only)

```
                        Billable Event Happens
                                  │
                                  ▼
                              Fee Event  (idempotent — one per billable moment)
                                  │
        ┌──────────────┬──────────┼───────────────┬──────────────────┐
        ▼              ▼          ▼               ▼                  ▼
   Placement Fee   Monthly    Conversion      Management        Replacement
   (on Joined,     Margin     Fee (within     Fee (managed      Guarantee
    commission)    (active    window only)    on-roll — open    (in-period exit →
                   contract)                   scope)            credit, not a charge)
                                  │
                                  ▼
                               Invoice  (built from one or many fee events)
                                  │
                          Approval + Dispatch
                       (separate governance gate —
                        segregation of duties)
                                  │
                                  ▼
                             Invoice Sent  (GST: CGST/SGST or IGST by state; TDS tracked)
                                  │
                                  ▼
                               Payment
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
                Full Paid                  Partial Paid
                    │                           │
                    ▼                           ▼
                 Closed                  Balance Tracked
                                                │
                                                ▼
                                             Overdue → Reminder/Escalation alerts
                                                        (due date; +30 days)
                                  (disputes / early termination → Credit Note vs original invoice)
```

## 3. Functional Roles (operate in ESS by role; tenant_admin governs in /app)

```
Recruiter        → source candidates · screen · schedule interviews · record outcomes
TA Lead          → all recruiter actions across team · reassign ownership · create reqs
Hiring Manager   → raise internal reqs · interview · selection recommendation
Account Manager  → client reqs · SPOC mgmt · submissions · conversion initiation   [client mgmt: ESS + /app]
HR Manager       → approvals per workflow · onboarding oversight · doc verification · offboarding
Finance          → fee events · invoices · payments · credit notes                 [finance ops: ESS + /app]
Hire Admin       → masters · templates · configurations  (/app only)
Management       → dashboards · reports · final approvals where configured
```

Panel ownership: hire operations run in **`/ess/hire`** gated by functional role; **`/app/hire`** holds
structural config (hire_admin) and tenant-admin governance. **Client management** and **finance operations**
are dual-owned (functional role OR tenant_admin); invoice approval/dispatch stays a separate SoD gate.

## 4. Commercial / Revenue Models

```
1. Internal Hiring        → no revenue (internal + none)
2. Commission Placement   → candidate joins client payroll → one-time placement fee
3. Contract (Margin)      → candidate on our payroll, deployed at client → monthly margin
4. Contract + Conversion  → monthly margin; if client converts within window → conversion fee
5. Management Fee         → managed on-roll deployment → fixed fee per resource   (v1 scope = open decision)
```

## 5. Entire Lifecycle in One Line

```
Requirement → Recruitment → Interview → Offer → Onboarding → Placement →
Contract Management → Conversion → Finance & Billing → Offboarding
```
