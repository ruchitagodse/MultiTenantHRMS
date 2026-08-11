# SSOT - asset-management Improvement Staging
## Status: Implemented (owner-confirmed 10-Aug-2026; reconciled from Proposed / Working Draft)

**Module:** `asset-management`  
**Project:** UJustGrow  
**Purpose of This File:** Track approved asset-management improvements before they are merged into the canonical SSOT at `module/ssot/05_SSOT_asset-management.md`.

## 1. How This File Should Be Used
This file is a staging document for asset-management enhancements that have been discussed and approved for implementation planning, but are not yet fully implemented and stabilized.

Use this file to capture:
- approved functional improvements
- related master-data dependencies
- business-rule changes under discussion
- rollout/migration notes
- implementation checkpoints

Do not treat this file as the final source of truth once implementation is complete.

Canonical rule:
- `05_SSOT_asset-management.md` remains the live canonical SSOT for current implemented behavior
- this improvement file collects upcoming changes
- after development and validation are complete, finalized items from this file should be merged into `05_SSOT_asset-management.md`

## 2. Recommended Process
Suggested workflow:
1. Discuss and capture improvement requests in this file
2. Refine business rules and dependencies
3. Implement feature changes
4. Validate with QA/UAT
5. Update the canonical `05_SSOT_asset-management.md`
6. Remove completed items from this file or mark them as merged

## 3. Improvement Items

### 3.1 Vendor Master Integration
**Status:** Approved for planning

Summary:
- vendor identity should move from free-text asset entry to a tenant-scoped Vendor Master
- asset-management should reference vendor records instead of relying only on free-text `vendorDetails`
- legacy owner text has been removed from the asset model; vendor master is now the only vendor identity source

Improvement scope:
- add Vendor Master dependency for asset create/edit flows
- support vendor selection from master data
- preserve `vendorDetails` only as vendor notes where needed
- allow downstream rental and AMC sections to use vendor references

Linked document:
- `module/ssot/05_SSOT_vendor-master.md`

Open decisions:
- whether `vendorDetails` becomes legacy-only or is repurposed as vendor notes
- whether vendor selection is optional or eventually required

Implementation checkpoints:
- vendor master module exists
- asset form supports vendor selector
- cross-tenant vendor validation enforced
- historical assets remain readable

### 3.2 Asset Category Master With Auto Asset Tag Generation
**Status:** Merged into canonical SSOT

Summary:
- asset category should move from free-text category entry to a tenant-scoped Asset Category Master
- category master should define category name, category code, and generation template
- asset tag should be generated automatically during asset creation based on category rules, with `asset_code` mirroring for compatibility

Example:
- `Mouse` -> category code `MOU`
- template `UJB/{categoryCode}/{counter}`
- generated asset tag `UJB/MOU/0001`

Improvement scope:
- category selection from master data
- transactional counter-based code generation
- archive/restore lifecycle for categories
- migration path for legacy free-text categories and manual asset codes

Linked document:
- `module/ssot/05_SSOT_asset-category-master.md`

Open decisions:
- whether a future admin correction flow should allow any manual override
- whether category changes can ever regenerate existing asset identifiers

Implementation checkpoints:
- category master module exists
- asset create flow uses category selector
- generated asset tag is issued only on successful create transaction
- concurrent create operations cannot produce duplicate generated identifiers

### 3.3 Asset Details Drawer Enrichment
**Status:** Approved for planning

Summary:
- the asset details drawer should be expanded to support financial, warranty, rental, and AMC information

Requested fields:
- `Cost`
- `Warranty Cost`
- `Is Warranty` (`Yes/No`)
- `Warranty Due Date` when warranty is enabled
- `Is Rental` (`Yes/No`)
- rental vendor
- rental start date
- rental end date
- rental billing cycle (`Monthly` / `Yearly`)
- rental amount
- `Is AMC` (`Yes/No`)
- AMC vendor
- AMC start date
- AMC end date
- AMC billing cycle (`Monthly` / `Yearly`)
- AMC amount

Recommended UX grouping:
- Financial
- Warranty
- Rental
- AMC

Business-rule direction:
- if `Is Warranty = Yes`, due date should be required
- if `Is Rental = Yes`, vendor, dates, billing cycle, and amount should be required
- if `Is AMC = Yes`, vendor, dates, billing cycle, and amount should be required
- rental and AMC vendor should come from Vendor Master where possible
- expired rental/AMC periods should remain visible historically
- `Cost` reuses the existing `purchaseOrRentalPrice` field
- rental and AMC are stored as separate current-state + history records
- rental and AMC are mutually exclusive as active commercial modes for the same asset
- existing assets are not auto backfilled into the new warranty/rental/AMC fields

Open decisions:
- clarify meaning of `Warranty Cost` vs extended warranty amount
- whether `Warranty Cost` should be treated as the purchase of warranty coverage or an audit-only amount

Implementation checkpoints:
- drawer sections are structured and readable
- conditional fields appear only when enabled
- validation rules are enforced
- vendor references align with Vendor Master

### 3.4 Asset Lifecycle Enhancement
**Status:** Implemented in workspace

Summary:
- the Asset Lifecycle area should be expanded to support a richer event-driven operational history
- lifecycle records should support more event types, multiple image uploads, clearer table structure, and a more consistent full-width layout
- status update section should also support multiple image uploads
- lifecycle tables should stay visible while add-entry actions open a focused side drawer

Requested event types:
- `Issue logged`
- `Audit`
- `Sent to repair`
- `Received from repair`
- `Issue resolved`

Improvement scope:
- expand lifecycle event type coverage beyond the current narrower maintenance model
- allow multiple image uploads for each lifecycle event
- allow multiple image uploads for each status update entry
- show titled log tables for each lifecycle section
- make maintenance entry and record disposal sections full width like the status update log section
- allow lifecycle/maintenance log entries to display uploaded images
- allow status update log entries to display uploaded images
- allow users to click lifecycle images and open them in a larger preview
- keep `Add entry` controls below each table while `Expand/Collapse` remains in the section header
- allow permanent deletion of lifecycle log records with corresponding bucket image cleanup
- restore asset status from allocation state when maintenance is resolved

Recommended UX direction:
- keep all lifecycle sections visually aligned
- use explicit section titles such as:
  - `Status Update Log`
  - `Maintenance Log` or `Lifecycle Event Log`
  - `Disposal Log`
- show image count, thumbnail, or `View images` action in lifecycle tables
- show image count, thumbnail, or `View images` action in status update tables
- open images in a larger modal/gallery/lightbox-style preview for inspection

Business-rule direction:
- lifecycle event images should belong to the lifecycle event, not the general asset gallery
- status update images should belong to the status update event, not the general asset gallery
- image upload should support multiple files per lifecycle event
- image upload should support multiple files per status update event
- event type values should be controlled from a fixed list
- `Received from repair` should be the canonical label spelling
- lifecycle images should remain visible historically for audit/evidence use
- `Issue logged` should move the asset to `under_maintenance`
- `Issue resolved` should return the asset to `allocated` when an active allocation exists, otherwise `available`
- `Received from repair` should remain a log-only repair checkpoint and should not restore the asset status by itself
- lifecycle record deletion should permanently remove stored evidence from the bucket

Open decisions:
- whether lifecycle images are optional for all event types or required for specific events such as `Audit` or `Sent to repair`
- whether status update images are optional for all status changes or required for selected transitions
- whether vendor and cost should be part of every lifecycle event schema or only certain event types
- whether lifecycle evidence images should be editable/removable after upload or treated as immutable audit evidence

Implementation checkpoints:
- lifecycle event type list is expanded and standardized
- lifecycle event records support multiple image uploads
- status update records support multiple image uploads
- each lifecycle log table has a clear title
- maintenance entry and record disposal sections use full-width layout
- lifecycle log tables show uploaded images
- status update log table shows uploaded images
- clicking lifecycle images opens a large preview
- lifecycle table headers control collapse/expand
- add-entry actions sit below each lifecycle table
- lifecycle record deletion removes both the row and its uploaded images
- maintenance resolution restores the asset to the current allocation state

### 3.5 Employee Asset Allocation and Deallocation Evidence
**Status:** Implemented in workspace

Summary:
- the employee details `Assets` tab should support multiple image uploads during asset allocation and deallocation actions
- the same evidence support should eventually be extended to asset replacement actions
- these uploads should capture handover/return evidence and should be separate from the asset master gallery

Current behavior note:
- current employee asset allocation and deallocation flows submit JSON payloads with dates and notes only
- current UI/API do not support image upload for allocation or deallocation actions

Improvement scope:
- allow multiple image uploads when allocating an asset to an employee
- allow multiple image uploads when deallocating/returning an asset from an employee
- allow multiple image uploads when replacing an employee asset
- store these images against the allocation/deallocation action record or allocation history evidence model
- expose uploaded evidence in the employee asset history view
- allow click-to-preview of uploaded evidence images in larger view

Recommended business direction:
- allocation/deallocation evidence images should not be mixed into the asset master image gallery
- evidence images should belong to the handover/return event history
- allocation evidence can capture condition at handover
- deallocation evidence can capture condition at return
- replacement evidence should capture both outgoing and incoming asset handover context where applicable
- admin-side allocate, deallocate, and replace evidence is optional
- replacement evidence should remain split across outgoing return and incoming handover contexts
- historical evidence should remain visible for audit and dispute resolution

Recommended UX direction:
- allocation form should include multiple image upload field
- deallocation flow should include multiple image upload field
- replacement flow should also include multiple image upload field
- allocation history table should show image count, thumbnail, or `View images` action where evidence exists
- clicking evidence images should open a large preview/modal/gallery

Open decisions:
- whether archived evidence should remain user-removable under controlled edit rules or stay immutable after save
- whether notes remain optional when images are uploaded

Implementation checkpoints:
- allocation UI supports multiple image upload
- deallocation UI supports multiple image upload
- replacement UI supports multiple image upload
- employee asset APIs support multipart upload or equivalent evidence-aware contract
- allocation/deallocation history surfaces show evidence images
- evidence images open in large preview from history

### 3.6 ESS Asset Receipt Acknowledgement
**Status:** Implemented in workspace

Summary:
- employees should be able to acknowledge asset receipt from the ESS profile `Assets` tab
- acknowledgement should allow the employee to upload multiple images showing what was actually received
- acknowledgement should be tied to the employee asset allocation record, not to the general asset gallery

Current behavior note:
- ESS `/ess/profile` under the `Assets` tab is currently read-only
- active and historical allocations are visible, but there is no employee-side acknowledgement action

Improvement scope:
- add employee-side `Acknowledge receipt` action for active asset allocations
- allow multiple image uploads during acknowledgement
- allow optional acknowledgement note to describe received condition, missing accessories, or visible issues
- store acknowledgement metadata against the specific allocation record or allocation-linked acknowledgement evidence model
- expose acknowledgement status in ESS and tenant-admin views
- allow click-to-preview of acknowledgement evidence images in larger view

Recommended business direction:
- acknowledgement should belong to the allocation lifecycle, not the asset master record
- acknowledgement images should represent receipt evidence for that employee and that allocation instance
- only the employee who owns the active allocation should be able to submit acknowledgement
- acknowledgement should remain historically visible after deallocation
- admin-side views should be able to see whether allocation was acknowledged and inspect uploaded evidence
- receipt acknowledgement is recorded once per allocation handover
- receipt acknowledgement may include an optional note and optional multiple evidence images
- tenant-admin views should be able to preview acknowledgement images in a larger viewer
- maintenance-related employee acknowledgement uses the same lifecycle evidence model only for `issue_logged` and `issue_resolved`
- maintenance acknowledgement is recorded once per qualifying maintenance event and must match the specific maintenance event ID so repeated issue cycles generate fresh acknowledgement requirements
- `Audit`, `Sent to repair`, and `Received from repair` remain log-only lifecycle events and do not create ESS acknowledgement actions

Recommended UX direction:
- in ESS active assets list, show acknowledgement status such as:
  - `Pending acknowledgement`
  - `Acknowledged`
- if allocation is active and not yet acknowledged, show `Acknowledge receipt` action
- acknowledgement form should include:
  - optional note
  - multiple image upload
- after submission, ESS should show acknowledgement timestamp/status
- acknowledgement images should be previewable in large modal/gallery view

Open decisions:
- whether acknowledgement can be edited/re-submitted under controlled rules after the first submission
- whether ESS should support only acknowledgement or also a future `Report issue with receipt` flow
- whether acknowledgement data should be stored directly on `employee_asset_allocations` or in a separate linked acknowledgement/evidence table

Implementation checkpoints:
- ESS assets tab supports employee acknowledgement action
- acknowledgement supports multiple image upload
- acknowledgement supports optional note and optional evidence
- acknowledgement status is visible in ESS active and/or history views
- tenant-admin views can see acknowledgement status and evidence
- acknowledgement images open in large preview
- only allocation owner can acknowledge their own active asset
- repeated `issue_logged` and `issue_resolved` cycles create fresh acknowledgement requirements tied to the new maintenance event ID

## 4. Proposed Future Canonical Changes
Once the above items are implemented and validated, the canonical `05_SSOT_asset-management.md` should be updated in at least these areas:
- purpose and ownership boundaries
- v1 scope
- data ownership and referenced master records
- interface contracts
- business rules
- failure cases
- audit requirements
- tests required
- implementation notes

## 5. Merge Readiness Checklist
Before updating the canonical SSOT, confirm:
- business rules are finalized
- API contracts are stable
- UI behavior matches agreed requirements
- migration/backfill approach is approved
- QA/UAT is completed
- unresolved decisions in this file are closed

## 6. Current Thought
Yes, this is a good working model.

Reason:
- it keeps the live SSOT clean and trustworthy
- it gives the team a structured place to collect approved improvements
- it reduces the risk of documenting future behavior as if it were already live

Recommendation:
- keep this staging file during active development
- update the main `05_SSOT_asset-management.md` only after implementation is complete and verified
- after merge, either delete this file or retain it as a short historical change-planning note with completed status
