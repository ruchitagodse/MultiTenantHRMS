# SSOT - exit-clearance-recovery Module
## Status: In Progress

**Module:** `exit-clearance-recovery`
**Project:** UJustGrow
**Depends On:** `module/ssot/05_SSOT_exit-cases.md`, `module/ssot/05_SSOT_asset-management.md`, `module/ssot/05_SSOT_document-management.md`, `module/ssot/05_SSOT_notifications.md`

## 1. Purpose
This module defines the exit-time clearance and recovery workspace.

It owns:
- department-wise no-dues orchestration
- company-asset recovery tracking for exits
- access deprovision tracking
- evidence and acknowledgement linkage for completed recovery steps

It does not own:
- original asset issuance records
- client-owned asset recovery responsibility
- access-provisioning source systems
- final-settlement calculation

## 2. v1 Scope
Clearance and recovery support:
- visibility of all company-recoverable assets tied to the exiting employee
- department clearance tracking for HR, IT, Admin, Finance, Reporting Manager, and similar functions
- access deprovision tracking for email, HRMS, VPN, attendance, and other approved systems
- pending, completed, blocked, and disputed recovery visibility
- evidence / acknowledgement attachment for recovered items
- completion gating before overall exit closure

Future-ready but deferred:
- configurable department-clearance templates by employee category
- automated integrations with SSO or IAM providers
- QR / barcode-assisted asset return scanning
- recovery penalty auto-posting into settlement

## 3. Data Ownership
Primary references:
- asset allocations / lifecycle records from `asset-management`
- evidence-document references from `document-management`

If a dedicated clearance projection is introduced, minimum fields should include:
- `id`
- `tenant_id`
- `exit_case_id`
- `department_clearance_summary`
- `recoverable_asset_count`
- `recovered_asset_count`
- `pending_asset_count`
- `access_deprovision_summary`
- `blocked_reason` (nullable)
- `status`
- `created_at`
- `updated_at`

Minimum action-level concepts:
- asset recovery item
- department clearance item
- access deprovision item
- evidence reference
- dispute / exception note

Recommended statuses:
- `Not Started`
- `In Progress`
- `Blocked`
- `Completed`

## 4. Interface Contracts

Required behaviors:
- `getExitClearance(exitCaseId, ctx)`
- `generateExitClearanceChecklist(exitCaseId, ctx)`
- `listRecoverableAssets(exitCaseId, ctx)`
- `recordAssetRecovery(exitCaseId, input, ctx)`
- `recordDepartmentClearance(exitCaseId, input, ctx)`
- `recordAccessDeprovision(exitCaseId, input, ctx)`
- `attachClearanceEvidence(exitCaseId, input, ctx)`
- `completeExitClearance(exitCaseId, ctx)`

Representative HTTP surfaces:
- `GET /api/tenant/exit/cases/[exitCaseId]/clearance`
- `POST /api/tenant/exit/cases/[exitCaseId]/clearance/checklist`
- `POST /api/tenant/exit/cases/[exitCaseId]/clearance/assets`
- `POST /api/tenant/exit/cases/[exitCaseId]/clearance/departments`
- `POST /api/tenant/exit/cases/[exitCaseId]/clearance/access`

Tenant admin / HR UI surfaces:
- `/app/exit/clearance`
- `/app/exit/clearance/[exitCaseId]`

## 5. Business Rules
- clearance data must be tenant-scoped
- only company-owned / agency-provided assets are mandatory recovery items
- client-provided assets may be shown as informational context but must not be enforced as company recovery obligations
- deprovision steps must be explicitly tracked and auditable
- HRMS/attendance deprovisioning is a tracked access item and, when mandatory, must complete before exit closure
- blocked or disputed recovery items must remain visible until resolved or formally waived
- overall exit completion must be blocked while mandatory clearance items remain unresolved
- clearance completion is an operational milestone and must not silently alter source asset history outside `asset-management`

## 6. Failure Cases
- cross-tenant clearance access -> not found
- attempting to require recovery of client-owned assets as mandatory company assets -> validation error
- marking clearance completed while mandatory assets or department steps are unresolved -> conflict
- attaching evidence to the wrong tenant or exit case -> not found / forbidden
- unauthorized function owner marking another department cleared without permission -> forbidden

## 7. Audit Requirements
Audit events required for:
- clearance checklist generated
- asset recovery recorded
- department clearance recorded
- access deprovision recorded
- dispute / blocked reason recorded
- clearance completed

## 8. Tests Required
- recoverable assets include only company-owned / agency-provided items as mandatory
- client-provided assets remain informational and do not block completion
- department clearance statuses persist and roll up correctly
- access deprovision records attach to the correct exit case
- clearance completion is blocked until mandatory items are complete
- evidence attachments remain tenant-scoped and linked correctly
- unauthorized users cannot mark restricted clearance actions

## 9. SSOT Rule
Exit clearance and recovery code must enforce an unambiguous distinction between company-recoverable obligations and informational third-party assets, keep every no-dues and deprovision step auditable, and block exit completion until mandatory recovery obligations are satisfied.
