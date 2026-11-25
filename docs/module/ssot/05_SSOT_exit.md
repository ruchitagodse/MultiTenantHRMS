# SSOT - exit Module (Program Overview)
## Status: In Progress

**Module:** `exit` (program overview / family spine)
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_memberships-users.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_departments.md`, `module/ssot/05_SSOT_offices.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_notifications.md`, `module/ssot/05_SSOT_payroll-management-mvp.md`, `module/ssot/05_SSOT_payroll-management-continuation.md`, `04_PRD.md`, `03B_CROSS_CUTTING.md`, `06_DEV_STANDARDS.md`

## 0. SSOT Family Index
This module is documented as a focused family. This file is the program spine; each sub-SSOT is the implementation contract for its area.

- `module/ssot/05_SSOT_exit.md` - this overview: shared concepts, family boundaries, workspace ownership, cross-module flow, reports, NFR, and implementation sequence.
- `module/ssot/05_SSOT_exit-dashboard.md` - monitoring and action-priority surface for ongoing exits.
- `module/ssot/05_SSOT_exit-cases.md` - primary operational case-management surface for employee exits.
- `module/ssot/05_SSOT_exit-clearance-recovery.md` - company recovery, no-dues, and access deprovision workspace.
- `module/ssot/05_SSOT_exit-settlement-payroll.md` - final-settlement and payroll-closure workspace.
- `module/ssot/05_SSOT_exit-documents.md` - exit-letter and supporting-document workspace.

## 1. Purpose
This module adds a tenant-scoped Exit pillar to UJustGrow for managing employee separation operationally from initiation through closure.

It is the **Exit** pillar of the platform's **Hire -> Work -> Grow -> Exit** lifecycle.

It owns:
- exit operations workspace structure
- case-led orchestration of exit work
- visibility of clearance, recovery, settlement, and document readiness
- employee-separation monitoring and completion gating

It does not own:
- canonical employee master record updates outside employee-owned fields
- asset lifecycle source records
- payroll calculation engine
- binary document storage backbone
- notification delivery policy

## 2. Core Concepts

### 2.1 One Exit Workspace, Multiple Source Systems
Exit is an orchestration family, not a replacement data domain for every downstream function.

The workspace coordinates:
- employee exit metadata from `employees`
- recoveries and asset state from `asset-management`
- settlement and closure amounts from `payroll-management`
- Exit-owned document records and history, with files stored through the approved platform storage provider

### 2.2 Case-Driven Progression
Every continuous employee exit event should be managed through one primary exit case.

That case coordinates:
- reason and dates
- ownership and follow-up
- clearance and recovery state
- settlement readiness
- document readiness
- completion gating

### 2.3 Completion Is Gated, Not Cosmetic
An exit must not appear complete only because a user moved a status manually.

Completion requires:
- work handover completion (project ownership, reporting relationships, unfinished assigned tasks, and pending reviews), or an audited urgent admin exception scoped to the outstanding responsibilities
- confirmed last working day
- mandatory clearance completion
- mandatory HRMS/attendance access deprovisioning
- settlement readiness per policy
- required exit-document readiness per policy

## 3. Family Structure

### 3.1 Exit Dashboard
The dashboard is the control tower for active exits.

It shows:
- total active exits
- status mix
- upcoming and overdue LWDs
- pending clearance, settlement, and document actions
- escalated cases

### 3.2 Exit Cases
This is the primary operational surface.

It manages:
- case creation
- owner assignment
- reason and dates
- case progression
- notes and internal follow-up

### 3.3 Clearance & Recovery
This handles company obligations at the time of exit.

It manages:
- no-dues checkpoints
- company asset recovery
- access deprovision tracking
- recovery evidence and exceptions

### 3.4 Settlement & Payroll
This handles money-related closure.

It manages:
- final-settlement preparation
- recoveries and payables summary
- approval and payout tracking
- payroll-closure readiness

### 3.5 Documents
This handles final paperwork.

It manages:
- exit letters
- acknowledgements
- settlement sheet visibility
- document readiness and retrieval

## 4. Workspace And Panel Ownership
Exit is a tenant operational workspace for HR/admin-led handling.

Primary route direction:
- `/app/exit` - dashboard
- `/app/exit/cases`

Accepted workspace design:
- Exit Cases is the primary operational workspace.
- Case details, retention, clearance, settlement, and documents are opened in stage-specific side drawers from the case workspace.
- Full-page routes for individual stages are not required in the current approved design.

Employee-detail relationship:
- the employee detail `Exit` tab remains part of the employee hub
- the Exit family becomes the cross-employee operational workspace
- the employee hub and Exit workspace must stay consistent on exit facts such as reason, resignation date, and LWD

## 5. Cross-Module Flow
The canonical operational chain is:

`Employee Exit Details -> Exit Case -> Clearance & Recovery -> Settlement & Payroll -> Documents -> Completion`

Key handoff rules:
- employee-side exit facts originate from employee-owned exit fields and approved exit-case updates
- clearance reads recoverable items from `asset-management`
- settlement reads recoveries and payroll inputs from source modules, not manual duplication by default
- documents are owned and tracked by the Exit module; it stores file metadata and uses the approved platform storage provider for the binary file
- dashboard is always downstream of all the above operational surfaces

## 6. Reports And Monitoring
Exit reporting should remain tenant-scoped and role-gated.

Minimum reporting visibility:
- active vs completed exits
- exits by department, office, and reason
- overdue clearance aging
- settlement pending aging
- document issuance pending count
- closure turnaround time

## 7. Non-Functional And Audit Requirements
- all exit data must be tenant-scoped
- every operationally significant action must be actor-stamped and time-stamped
- cross-tenant access returns `404`, not `403`
- completion gating must be deterministic and auditable
- exit history must remain readable after employee status changes
- no downstream source-of-truth module should be bypassed by convenience writes in the Exit workspace

## 8. Implementation Sequence
Recommended sequence:
1. `05_SSOT_exit-cases.md`
2. `05_SSOT_exit-clearance-recovery.md`
3. `05_SSOT_exit-settlement-payroll.md`
4. `05_SSOT_exit-documents.md`
5. `05_SSOT_exit-dashboard.md`

Reason:
- the dashboard should summarize stable operational entities rather than define them first

## 9. SSOT Rule
Exit code must operate as a tenant-scoped orchestration family over employee exit facts, recovery readiness, settlement closure, and Exit-owned document completeness. It must block closure when mandatory obligations remain unresolved and present the approved drawer-based workflow from Exit Cases.
