# Vendor Master Development Plan

## Status
Working implementation plan aligned to:
- `docs/module/ssot/05_SSOT_vendor-master.md`
- `docs/module/ssot/05_SSOT_asset-management.md`
- `docs/04B_MODULE_BREAKDOWN.md`
- `docs/04D_RTM.md`

This document is the step-by-step delivery checklist for implementing Vendor Master safely without breaking legacy asset data.

## Goal
Create a tenant-scoped vendor registry that becomes the canonical source of vendor identity for Asset Master and future downstream workflows.

The implementation must:
- keep vendor data tenant-scoped
- support soft archive and restore
- enforce case-insensitive uniqueness for vendor name
- preserve legacy free-text vendor values during migration
- let Asset Master reference `vendor_id` without losing historical `vendorDetails`

## Delivery Rule
We will implement this in reviewable phases.

Do not start the next phase until the current phase is complete and verified.

Each phase should include:
- schema changes
- service logic
- API routes
- UI work if needed for that phase
- tests
- migration/backfill notes if applicable

## Phase 0: Lock The Contract
Goal:
Make sure the implementation target is clear before writing code.

Tasks:
- [ ] Confirm the final vendor-master field list
- [ ] Confirm `vendor_name` is the canonical display identity
- [ ] Confirm `vendor_code` remains optional
- [ ] Confirm archived vendors are hidden from new selection by default
- [ ] Confirm historical records may still display archived vendors
- [ ] Confirm cross-tenant vendor lookup must fail
- [ ] Confirm Asset Master will store `vendor_id` and keep `vendorDetails` temporarily
- [ ] Confirm audit events required for create, update, archive, restore, and migration remap

Exit criteria:
- The SSOT and implementation plan agree on behavior
- No open product ambiguity blocks coding

## Phase 1: Database And Schema
Goal:
Add the master-data shape for vendors and the downstream reference from assets.

Tasks:
- [ ] Add `vendors` table
- [ ] Add required tenant ownership columns
- [ ] Add core identity fields
- [ ] Add contact and address fields
- [ ] Add `is_active`, `archived_at`, `created_at`, and `updated_at`
- [ ] Add `assets.vendor_id` as a nullable reference
- [ ] Add indexes for tenant-scoped lookup and archive filtering
- [ ] Add uniqueness enforcement for active vendor name
- [ ] Add uniqueness enforcement for active vendor code when present

Acceptance checks:
- [ ] Vendors are tenant-scoped at the database level
- [ ] Duplicate vendor name cannot be inserted for the same tenant
- [ ] Duplicate vendor code cannot be inserted for the same tenant when provided
- [ ] Asset rows can store null vendor references during migration

## Phase 2: Vendor Service Layer
Goal:
Implement the canonical vendor behavior behind the API.

Tasks:
- [ ] Implement `listVendors(tenantId, filters, ctx)`
- [ ] Implement `getVendorById(vendorId, tenantId, ctx)`
- [ ] Implement `createVendor(input, ctx)`
- [ ] Implement `updateVendor(input, ctx)`
- [ ] Implement `archiveVendor(vendorId, tenantId, ctx)`
- [ ] Implement `restoreVendor(vendorId, tenantId, ctx)`
- [ ] Implement `listVendorUsage(vendorId, tenantId, ctx)` if the UI will show usage
- [ ] Enforce tenant checks in every read/write path
- [ ] Enforce tenant-admin-only maintenance access
- [ ] Enforce archive/restore state validation
- [ ] Reject duplicate vendor names case-insensitively
- [ ] Reject duplicate vendor codes per tenant when present

Acceptance checks:
- [ ] Create returns a tenant-scoped vendor record
- [ ] Update preserves tenant boundaries
- [ ] Archive does not delete historical data
- [ ] Restore re-enables future selection
- [ ] Cross-tenant access returns not found or forbidden as appropriate

## Phase 3: Vendor APIs
Goal:
Expose vendor-master through tenant routes.

Tasks:
- [ ] Add `GET /api/tenant/vendors`
- [ ] Add `POST /api/tenant/vendors`
- [ ] Add `GET /api/tenant/vendors/[vendorId]`
- [ ] Add `PATCH /api/tenant/vendors/[vendorId]`
- [ ] Add `DELETE /api/tenant/vendors/[vendorId]`
- [ ] Add `POST /api/tenant/vendors/[vendorId]/restore`
- [ ] Map route validation to the service layer
- [ ] Add consistent error handling for conflicts, validation errors, and forbidden actions

Acceptance checks:
- [ ] API responses are tenant-scoped
- [ ] API rejects unauthorized maintenance
- [ ] API returns stable payloads for list/detail flows
- [ ] Restore endpoint behaves correctly for archived and non-archived vendors

## Phase 4: Vendor Master UI
Goal:
Add the settings surface so tenant admins can manage vendors.

Tasks:
- [ ] Add a `Vendor Master` entry under tenant settings
- [ ] Build a vendor table with required columns
- [ ] Show vendor name
- [ ] Show vendor code
- [ ] Show primary contact
- [ ] Show phone/email
- [ ] Show active/archived status
- [ ] Show usage/reference count if available
- [ ] Add row actions for edit, archive, and restore
- [ ] Build vendor create/edit form
- [ ] Include vendor name, code, contact person, phone, email, address fields, tax ID, and notes
- [ ] Add search/filter behavior for the vendor list

Acceptance checks:
- [ ] Tenant admin can manage vendors from settings
- [ ] Archived vendors are clearly labeled
- [ ] Archived vendors are not selectable for new downstream assignments by default
- [ ] Historical vendor references remain visible

## Phase 5: Asset Master Integration
Goal:
Switch Asset Master from free-text vendor handling toward governed vendor references.

Tasks:
- [ ] Add vendor selector to Asset Master create/edit
- [ ] Persist selected vendor as `vendor_id`
- [ ] Keep `vendorDetails` for migration and legacy notes
- [ ] Ensure downstream writes never create cross-tenant vendor references
- [ ] Ensure archived vendors are excluded from new assignment lists by default
- [ ] Ensure historical asset records can still render archived vendor names

Acceptance checks:
- [ ] Asset records can store a valid vendor reference
- [ ] Legacy assets with free-text vendor values remain readable
- [ ] New assets can choose from active vendors only
- [ ] The asset module does not redefine vendor identity rules

## Phase 6: Migration And Backfill
Goal:
Move legacy free-text vendor values toward the master without breaking records.

Tasks:
- [ ] Identify obvious free-text vendor matches
- [ ] Backfill only safe matches into vendor master references
- [ ] Preserve unmatched free-text values
- [ ] Do not silently discard unresolved vendor text
- [ ] Record vendor reference remap events for audit
- [ ] Keep the migration path explicit and reversible where possible

Suggested migration order:
1. Introduce `vendors` and nullable `assets.vendor_id`
2. Backfill obvious free-text matches
3. Switch asset UI to vendor selector
4. Keep legacy `vendorDetails` until the text is no longer needed

Acceptance checks:
- [ ] No legacy asset loses vendor information
- [ ] Safe matches are mapped correctly
- [ ] Uncertain values remain preserved
- [ ] Migration audit trail exists

## Phase 7: Tests And Hardening
Goal:
Prove the contract holds before we treat the feature as done.

Tests to add:
- [ ] Tenant admin can create vendor with a unique name
- [ ] Duplicate vendor name is rejected case-insensitively per tenant
- [ ] Duplicate vendor code is rejected per tenant when provided
- [ ] Cross-tenant vendor access is rejected
- [ ] Archived vendor is not selectable for new asset assignment
- [ ] Archived vendor remains visible on historical linked records
- [ ] Tenant admin can restore archived vendor
- [ ] Asset module can store and read valid `vendor_id`
- [ ] Legacy asset vendor text remains readable during transition
- [ ] Unauthorized vendor maintenance is rejected
- [ ] Restore of non-archived vendor fails cleanly

Hardening tasks:
- [ ] Add audit events for create, update, archive, restore, and migration remap
- [ ] Confirm usage count is derived rather than manually maintained unless explicitly needed
- [ ] Confirm UI and API error states are user-friendly

## Phase 8: Final Review And Handoff
Goal:
Freeze the implementation contract and mark it ready for normal use.

Tasks:
- [ ] Review against `05_SSOT_vendor-master.md`
- [ ] Review against `05_SSOT_asset-management.md`
- [ ] Confirm docs/RTM alignment
- [ ] Confirm migration path is documented
- [ ] Confirm no open ambiguity remains
- [ ] Mark implementation complete only after tests pass

Exit criteria:
- Vendor Master works as the canonical tenant-scoped vendor registry
- Asset Master uses vendor references safely
- Legacy data remains intact
- The implementation matches the SSOT

## Working Checklist
Use this as the short day-to-day execution list.

- [ ] Phase 0 locked
- [ ] Phase 1 schema landed
- [ ] Phase 2 service layer landed
- [ ] Phase 3 APIs landed
- [ ] Phase 4 UI landed
- [ ] Phase 5 Asset Master integration landed
- [ ] Phase 6 migration/backfill landed
- [ ] Phase 7 tests and hardening landed
- [ ] Phase 8 review complete
- [x] Vendor backfill script created

## Notes
- Keep implementation changes small and reviewable.
- Prefer soft archive over hard delete.
- Do not remove `vendorDetails` until migration is fully safe.
- Do not let Asset Master define its own vendor identity rules.
- If a vendor cannot be mapped confidently during migration, preserve the legacy text and defer cleanup.
