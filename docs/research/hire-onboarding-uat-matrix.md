# Hire Onboarding UAT Matrix

Purpose: validate the offer-to-onboarding flow across the main Hire workforce/payroll combinations, using a repeatable pass/fail checklist instead of ad hoc testing.

Scope:
- starts at `Selection approved / Offer created`
- covers `Offer -> Accepted -> Onboarding -> Documents -> Joining -> Induction -> Assets -> Completion -> Close`
- covers both `full` and `light` onboarding tracks

Out of scope for this pass:
- placement/contracts/finance/offboarding beyond what onboarding already triggers or displays

## Scenario Matrix

| Scenario | Hiring type | Commercial model | Payroll relationship | Expected onboarding track | Why this matters |
| --- | --- | --- | --- | --- | --- |
| A | Internal requisition | Internal permanent | Internal | Full | Baseline full onboarding for own-company hiring |
| B | External managed resource | Management fee | Internal | Full | External client context but still our payroll |
| C | External contract staffing | Contract margin | Agency payroll at client | Full | Contractor/client deployment path with full onboarding obligations |
| D | External permanent placement | Commission placement | Client payroll | Light | Placement handoff path with minimal post-offer onboarding |

## Required Test Data Per Scenario

Before starting UAT for each scenario, make sure these exist:

- one open requisition with correct commercial model + payroll relationship
- one candidate already linked to the requisition
- screening completed
- interview rounds completed
- selection approved
- offer created, submitted, approved, and released
- candidate able to accept the offer

## Core Flow Checklist

Run this for every scenario.

### 1. Offer stage

- [ ] Offer appears on the correct candidate-requisition link
- [ ] Offer version, joining date, and compensation fields show correctly
- [ ] Candidate can accept the offer
- [ ] Accepting the offer creates exactly one onboarding case
- [ ] Re-opening or revisiting the offer does not create a duplicate onboarding case

### 2. Onboarding case creation

- [ ] Onboarding case opens against the correct candidate and requisition
- [ ] Candidate name, requisition code, position title, and client are correct
- [ ] Track is derived correctly:
  - [ ] A = Full
  - [ ] B = Full
  - [ ] C = Full
  - [ ] D = Light
- [ ] Overall status after start is sensible (`initiated` / `pre_joining`)
- [ ] Activity log shows onboarding started

### 3. Pre-joining

- [ ] Joining date can be confirmed
- [ ] BGV fields can be updated where applicable
- [ ] Reminder schedule renders
- [ ] Deferral stores new date and history
- [ ] Withdraw requires reason and remarks
- [ ] Activity log clearly shows join-date update / defer / withdraw

### 4. Documents

- [ ] Checklist is generated automatically for the case
- [ ] Checklist matches the employee-category expectation
- [ ] Required documents are visibly marked
- [ ] Upload form shows correct validation guidance
- [ ] PAN requires valid PAN format
- [ ] Aadhaar requires exactly 12 digits
- [ ] Bank requires document/reference number
- [ ] Successful upload updates the checklist row out of `pending_upload`
- [ ] Uploaded document can be opened
- [ ] Document can move to `under_verification`
- [ ] Document can be approved
- [ ] Document can be rejected with a remark
- [ ] Rejected document can be re-uploaded as a new version
- [ ] Version history remains visible
- [ ] Completion blockers update based on document approval state

### 5. Joining

- [ ] Joining can be recorded once
- [ ] Employee record is created/linked once only
- [ ] Client-issued employee ID/email can be stored where relevant
- [ ] NDA and policy acknowledgements can be captured
- [ ] Joining status updates correctly
- [ ] Activity log shows joining clearly
- [ ] No-show path works only within allowed grace window

### 6. Induction

- [ ] Full-track scenarios show induction section
- [ ] Light-track scenario behaves correctly for induction expectations
- [ ] HR / Functional / Compliance inductions can be scheduled or completed
- [ ] Induction completion affects completion blockers correctly
- [ ] Activity log shows induction changes clearly

### 7. Assets & access

- [ ] Full-track scenarios show asset allocation
- [ ] Light-track scenario behaves correctly for asset expectations
- [ ] Asset/access type can be added
- [ ] Status transitions behave correctly:
  - [ ] requested
  - [ ] provisioned
  - [ ] allocated
  - [ ] acknowledged
- [ ] Invalid transitions are not shown or not allowed
- [ ] Completion blockers update when asset acknowledgement is done

### 8. Completion gate

- [ ] Completion tab explains remaining blockers clearly
- [ ] Full-track closure requires all applicable criteria
- [ ] Light-track closure requires only the expected criteria
- [ ] Manager/SPOC confirmation behaves correctly
- [ ] HR close is blocked until criteria are satisfied
- [ ] Successful close updates status clearly
- [ ] Activity log shows completion evaluation / confirmation / close clearly

## Scenario-Specific Expectations

### Scenario A — Internal permanent

- [ ] Full checklist should appear
- [ ] Induction required
- [ ] Assets required
- [ ] Completion cannot close without docs + joining + induction + assets + confirmation + HR close

### Scenario B — Managed resource

- [ ] External client context is still visible during onboarding
- [ ] Track is still Full
- [ ] Client NDA / client-sensitive docs behave correctly if applicable
- [ ] Joining and completion still follow full-track behavior

### Scenario C — Contract staffing

- [ ] Contractor/client deployment context remains visible
- [ ] Track is Full
- [ ] Contract-related onboarding docs appear where applicable
- [ ] Asset section works for agency/client-provided allocation mix

### Scenario D — Commission placement

- [ ] Track is Light
- [ ] Checklist is lighter than full-track cases
- [ ] Induction/asset expectations match light-track logic
- [ ] Completion closes with the lighter gate, not the full-track gate

## Bug Capture Template

Use this when you find a problem.

| ID | Scenario | Step | Expected | Actual | Severity | Status |
| --- | --- | --- | --- | --- | --- | --- |
| HIRE-ONB-UAT-001 |  |  |  |  |  |  |

## Recommended Execution Order

1. Run Scenario A first to validate the baseline full-track path.
2. Run Scenario D second to validate the light-track path.
3. Run Scenario B third to validate external + full-track behavior.
4. Run Scenario C last to validate contractor/client deployment specifics.

## Exit Criteria For This UAT Pass

- all four scenarios complete from accepted offer to onboarding close
- no duplicate onboarding case creation
- document upload/open/verify/reject/reupload works
- joining is recorded once only
- full vs light track is always derived correctly
- completion gate blocks and releases correctly
- activity log is readable enough for HR/UAT reviewers
