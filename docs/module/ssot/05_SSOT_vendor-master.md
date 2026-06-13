# SSOT - vendor-master Module
## Status: Proposed

**Module:** `vendor-master`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped master vendor records used by asset and future procurement-related workflows.

It owns:
- vendor master create/update/list/archive behavior for each tenant
- canonical vendor identity used by downstream modules
- vendor-level business details such as contact, address, tax, and support references
- tenant-scoped uniqueness rules for vendor names and optional vendor codes
- validation and lifecycle of active vs archived vendor records

It does not own:
- asset inventory lifecycle
- asset allocation or asset status transitions
- procurement purchase orders
- invoice, billing, or accounting workflows
- AMC, warranty, or contract execution workflows beyond storing vendor-reference metadata

## 2. v1 Scope
Vendor Master in v1 supports:
- tenant-admin vendor listing
- tenant-admin vendor creation
- tenant-admin vendor update
- tenant-admin vendor archive/restore
- vendor selection from downstream modules such as Asset Master
- backward-compatible coexistence with legacy free-text vendor values during migration

Tenant/admin behavior:
- tenant admin can create a reusable vendor once and use it across many assets
- tenant admin can keep vendor records tenant-scoped
- tenant admin can mark vendors inactive or archived without deleting historical references
- tenant admin can search and filter vendor records in settings
- tenant admin can see whether a vendor is currently referenced by assets

Explicitly deferred unless later approved:
- vendor portal access
- purchase-order management
- payment tracking
- performance scoring
- document collection workflows

## 3. Data Ownership

Primary tables:
- `vendors`

Referenced by downstream tables:
- `assets.vendor_id`

Minimum `vendors` fields:
- `id`
- `tenant_id`
- `vendor_name`
- `vendor_code` (optional)
- `contact_person` (optional)
- `email` (optional)
- `phone` (optional)
- `address_line_1` (optional)
- `address_line_2` (optional)
- `city` (optional)
- `state` (optional)
- `postal_code` (optional)
- `country` (optional)
- `tax_id` (optional)
- `website` (optional)
- `notes` (optional)
- `is_active`
- `archived_at`
- `created_at`
- `updated_at`

Required uniqueness constraints:
- unique active `vendor_name` per `tenant_id` (case-insensitive)
- unique active `vendor_code` per `tenant_id` when vendor code exists

Required indexes for scale:
- `(tenant_id, vendor_name)` on `vendors`
- `(tenant_id, is_active, updated_at)` on `vendors`
- `(tenant_id, archived_at)` on `vendors`

## 4. Interface Contracts

Required behaviors:
- `listVendors(tenantId, filters, ctx)`
- `getVendorById(vendorId, tenantId, ctx)`
- `createVendor(input, ctx)`
- `updateVendor(input, ctx)`
- `archiveVendor(vendorId, tenantId, ctx)`
- `restoreVendor(vendorId, tenantId, ctx)`
- `listVendorUsage(vendorId, tenantId, ctx)` if reference visibility is exposed in UI

Required tenant API surfaces:
- `GET /api/tenant/vendors`
- `POST /api/tenant/vendors`
- `GET /api/tenant/vendors/[vendorId]`
- `PATCH /api/tenant/vendors/[vendorId]`
- `DELETE /api/tenant/vendors/[vendorId]`
- `POST /api/tenant/vendors/[vendorId]/restore`

Required UI surfaces:
- settings entry labeled `Vendor Master` under tenant settings
- vendor-master table with at least:
  - vendor name
  - vendor code
  - primary contact
  - phone/email
  - active/archived status
  - reference count or usage indicator if available
  - row actions
- vendor create/edit form with at least:
  - vendor name
  - vendor code
  - contact person
  - phone
  - email
  - address fields
  - tax ID
  - notes

Downstream integration contract:
- asset-management must store vendor reference by `vendor_id` for governed vendor identity
- legacy asset free-text `vendorDetails` may remain temporarily for migration or per-asset notes
- downstream modules must not create cross-tenant vendor references

## 5. Business Rules
- all vendor data is tenant-scoped
- only tenant admin can create, edit, archive, or restore vendors in v1
- archived vendors must not appear as selectable options in new downstream assignments by default
- archived vendors may remain visible on historical records that already reference them
- vendor name is the canonical human-readable identity of a vendor
- vendor code is optional but must be unique per tenant when used
- vendor records must support soft archive rather than hard delete in v1
- vendor archive must not break historical asset records that already reference the vendor
- vendor restore re-enables selection for future downstream records
- duplicate vendor creation by case-only variation must be rejected
- downstream modules may allow null vendor reference if business flow does not require vendor selection
- legacy asset `vendorDetails` values must not be silently discarded during migration
- if a legacy free-text value cannot be confidently mapped, it must remain preserved until user cleanup or approved migration logic resolves it

## 6. Failure Cases
- duplicate vendor name per tenant -> conflict
- duplicate vendor code per tenant -> conflict
- cross-tenant vendor lookup -> not found
- unauthorized vendor maintenance attempt -> forbidden
- restore of non-archived vendor -> validation error
- archive of already archived vendor -> validation error or idempotent success by implementation choice
- downstream attempt to assign vendor from another tenant -> validation error / not found

## 7. Audit Requirements
Audit events required for:
- vendor created
- vendor updated
- vendor archived
- vendor restored
- vendor reference remap during approved migration scripts if automated backfill is executed

## 8. Tests Required
- tenant admin can create vendor with unique name
- tenant admin can update vendor details
- duplicate vendor name is rejected case-insensitively per tenant
- duplicate vendor code is rejected per tenant when provided
- cross-tenant vendor access is rejected
- archived vendor is not selectable for new asset assignment
- archived vendor remains visible on historical linked records
- tenant admin can restore archived vendor
- asset module can store and read valid `vendor_id` reference
- legacy asset records with free-text vendor details remain readable during transition

## 9. SSOT Rule
Vendor-master code must own canonical vendor identity for tenant-scoped business records. Downstream modules may reference vendors but must not redefine vendor identity rules outside this contract.

## 10. Implementation Notes
- prefer soft archive using `archived_at`
- enforce tenant-scoped case-insensitive uniqueness for `vendor_name`
- expose vendor selector contracts optimized for downstream lookup components
- keep migration path explicit:
  - Phase 1: introduce `vendors` and nullable `assets.vendor_id`
  - Phase 2: backfill obvious free-text matches into vendor master
  - Phase 3: switch asset create/edit UI to vendor selector
  - Phase 4: retain `vendorDetails` only for legacy text or rename it to vendor notes if approved
- if usage count is shown in UI, compute from downstream references instead of duplicating mutable counters unless performance requires materialization
