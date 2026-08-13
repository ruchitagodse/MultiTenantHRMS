# SSOT - exit-settlement-payroll Module
## Status: Implemented

**Module:** `exit-settlement-payroll`  
**Depends On:** `05_SSOT_exit.md`, payroll, attendance, leave, and asset-management modules

## 1. Purpose
Owns settlement preparation, adjustments, approval, payment state, and exit-type settlement guidance. It does not replace payroll as the source of statutory or salary facts.

## 2. Applicability
Settlement applies to resignation, termination, and absconding exits.

- Resignation follows normal final-settlement handling.
- Termination may record a termination adjustment.
- Absconding may record notice-recovery and asset-recovery adjustments.

These are controlled settlement adjustments; they do not automatically change source payroll, asset, or attendance data.

## 3. Rules
- A confirmed LWD is required before settlement preparation.
- Settlement approval remains separate from payment completion.
- Completion accepts only approved or paid settlement state.
- Settlement values, adjustments, approvals, and payment references are tenant-scoped and audited.

## 4. Tests
- each exit type opens settlement and shows its applicable guidance;
- preparation without confirmed LWD fails;
- unapproved settlement blocks exit completion;
- payment cannot be recorded before approval.
