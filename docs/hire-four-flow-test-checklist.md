# Hire Four Flow Test Checklist

Purpose: test the current Hire flow with four realistic external commercial cases and capture bugs/missing fields discovered during use.

## Test Cases

| Case | Client | Commercial model | Payroll relationship | Expected current coverage |
| --- | --- | --- | --- | --- |
| 1 | Flow Test Commission Client | Commission placement | Client payroll | Client, billing config, requisition, candidate, screening, submission, interview |
| 2 | Flow Test Contract Margin Client | Contract margin | Agency payroll at client | Client, billing config, requisition, candidate, screening, submission, interview |
| 3 | Flow Test Conversion Client | Contract plus conversion | Agency payroll at client | Client, billing config, requisition, candidate, screening, submission, interview, conversion clause data |
| 4 | Flow Test Management Fee Client | Management fee | Agency payroll at client | Client, billing config, requisition, candidate, screening, submission, interview |

## Pass 1: Current Flow Verification

- [ ] Client list shows all four flow-test clients clearly.
- [ ] Client billing config shows commercial model, rate basis/value, payment terms, replacement guarantee, overhead, and conversion defaults where applicable.
- [ ] Requisition list shows all four test requisitions and makes commercial model/payroll relationship visible enough.
- [ ] Requirement/requisition context does not confuse client payroll, agency payroll, and management fee cases.
- [ ] Candidate database shows all four test candidates.
- [ ] Candidate row action area stays compact and readable.
- [ ] Manage pipeline drawer opens for each candidate without losing context.
- [ ] Pipeline drawer shows candidate, requisition, client, source, and status.
- [ ] Screening drawer shows fit fields, CTC, availability, notice period, and decision correctly.
- [ ] Submission drawer shows client SPOC, portal fields, follow-up dates, feedback, and status correctly.
- [ ] Interview drawer shows conductor, round type, schedule, mode, panel, and current status correctly.
- [ ] Closing/cancelling a stage returns to the pipeline drawer.

## Bugs / Missing Fields Found

| ID | Area | Case | Issue | Severity | Status |
| --- | --- | --- | --- | --- | --- |
| HIRE-TEST-001 | Client billing UI | All four | Billing config drawer stores but does not expose rate basis, GSTIN, overhead percent, conversion window/basis/value fields. This blocks validating payment-model setup from UI. | High | Data/build retest passed; visual pending |
| HIRE-TEST-002 | Requisition list UI | All four | Requisition list shows derived employee category but not explicit payroll relationship or commercial model, so testers cannot quickly distinguish commission, margin, conversion, and management fee cases. | Medium | Data/build retest passed; visual pending |
| HIRE-TEST-003 | Candidate pipeline context | All four | Candidate/requisition API and pipeline drawer do not expose commercial model, payroll relationship, derived employee category, or conversion clause context. Candidate pipeline therefore loses the payment-model context needed for end-to-end testing. | High | Data/build retest passed; visual pending |

## Known Boundary

This pass intentionally stops before Selection, Offer, Joining, Placement, Contract, Fee Event, Invoice, and Payment. Bugs discovered there should become the next implementation slices after the current pipeline is verified.
