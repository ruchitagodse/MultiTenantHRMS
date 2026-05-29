# SSOT - asset-management Module
## Status: In Progress (Canonical Status Model Active)

**Module:** `asset-management`  
**Project:** SaaSHRMS  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `module/ssot/05_SSOT_employees.md`, `module/ssot/05_SSOT_ess-portal.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped company assets and employee asset allocation lifecycle.

It owns:
- asset master create/update/list/archive behavior in Settings
- asset image upload and gallery metadata for each asset
- asset allocation, replacement, deallocation, and history behavior for employee records
- ESS read-only visibility for employee asset details and allocation history
- asset status transitions linked to allocation lifecycle

It does not own:
- employee source record creation or employment lifecycle
- identity/session verification
- procurement, vendor purchase workflow, or accounting/depreciation workflows

## 2. v1 Scope
Asset Management supports:
- Settings workspace section `Asset Master`
- employee detail tab `Assets` for tenant admin/HR users
- ESS profile tab `Assets` for employee read-only visibility
- allocation history timeline with allocation and return dates
- asset replacement workflow in employee detail
- multiple image upload for asset records (gallery style)
- tenant asset-master overview filters, sorting, and pagination for scale

Tenant/admin side behavior:
- HR can add new assets
- HR can edit existing asset metadata
- HR can archive/delete assets from active catalog
- HR can upload multiple images while creating an asset
- HR can add/remove/reorder asset images during asset edit
- HR can allocate an available asset to an employee
- HR can replace an allocated asset with another available asset
- HR can remove/deallocate an assigned asset
- HR can view allocation history per employee and per asset
- HR can view current holder snapshot in asset master when an asset is allocated
- HR can open per-asset allocation history from asset-master list context
- HR can filter by status and sort/paginate asset inventory from tenant side
- HR can import legacy asset-master CSV records through preview/apply flow
- HR can run controlled owner-mapping and allocation onboarding scripts after master import

ESS side behavior:
- employee can view currently assigned assets
- employee can view asset metadata and current status
- employee can view own allocation history only
- employee can filter/search own asset list and own asset history list in ESS UI
- employee can view uploaded asset images from ESS assets and history tables
- employee cannot allocate, replace, or deallocate in v1

## 3. Data Ownership

Primary tables:
- `assets`
- `asset_images`
- `employee_asset_allocations`
- `employee_asset_events`

Minimum `assets` fields:
- `id`
- `tenant_id`
- `asset_name`
- `asset_category`
- `asset_code` (human-readable ID / serial / tag)
- `serial_number` (optional, if separate from code)
- `description`
- `status`
- `procured_on` (optional)
- `archived_at`
- `created_at`
- `updated_at`

Minimum `employee_asset_allocations` fields:
- `id`
- `tenant_id`
- `asset_id`
- `employee_id`
- `allocated_by_membership_id`
- `allocation_date`
- `expected_return_date` (optional)
- `actual_return_date` (optional)
- `status`
- `replacement_of_allocation_id` (optional)
- `notes` (optional)
- `created_at`
- `updated_at`

Minimum `employee_asset_events` fields:
- `id`
- `tenant_id`
- `asset_id`
- `employee_id` (optional for unallocated events)
- `allocation_id` (optional)
- `event_type`
- `event_at`
- `actor_membership_id`
- `payload_json` (optional structured metadata)
- `created_at`

Minimum `asset_images` fields:
- `id`
- `tenant_id`
- `asset_id`
- `file_name`
- `file_url`
- `storage_path`
- `mime_type`
- `file_size_bytes`
- `sort_order`
- `is_primary`
- `created_at`
- `updated_at`

Canonical status values for `assets`:
- `available`
- `allocated`
- `under_maintenance`
- `retired`
- `disposed`
- `archived`

Legacy aliases accepted during migration/import normalization:
- `inventory`, `in_storage`, `not_in_use`, `returned` -> `available`
- `in_use` -> `allocated` (or `available` when no active allocation exists during normalization pass)
- `faulty` -> `under_maintenance` (and condition may be set to `not_working`)

Minimum status values for `employee_asset_allocations`:
- `active`
- `returned`
- `replaced`
- `cancelled`

Required uniqueness constraints:
- unique active `asset_code` per `tenant_id`
- unique active `serial_number` per `tenant_id` when serial exists
- at most one active allocation per asset at a time

Required indexes for scale:
- `(tenant_id, status, updated_at)` on `assets`
- `(tenant_id, asset_id, sort_order)` on `asset_images`
- `(tenant_id, employee_id, status, allocation_date)` on `employee_asset_allocations`
- `(tenant_id, asset_id, event_at)` on `employee_asset_events`

## 4. Interface Contracts

Required behaviors:
- `listAssets(tenantId, filters, ctx)`
- `getAssetById(assetId, tenantId, ctx)`
- `createAsset(input, ctx)`
- `updateAsset(input, ctx)`
- `archiveAsset(assetId, tenantId, ctx)`
- `allocateAssetToEmployee(input, ctx)`
- `replaceEmployeeAsset(input, ctx)`
- `deallocateEmployeeAsset(input, ctx)`
- `listEmployeeAssets(employeeId, tenantId, ctx)`
- `listEmployeeAssetHistory(employeeId, tenantId, ctx)`
- `listAssetAllocationHistory(assetId, tenantId, ctx)`
- `listEssMyAssets(ctx)`
- `listEssMyAssetHistory(ctx)`

Required tenant API surfaces:
- `GET /api/tenant/assets`
- `POST /api/tenant/assets` (multipart, supports multiple `images[]`)
- `GET /api/tenant/assets/[assetId]`
- `PATCH /api/tenant/assets/[assetId]` (supports metadata update and optional image add/remove/reorder payload)
- `DELETE /api/tenant/assets/[assetId]`
- `GET /api/tenant/assets/[assetId]/history`
- `POST /api/tenant/assets/[assetId]/restore`
- `GET /api/tenant/employees/[employeeId]/assets`
- `POST /api/tenant/employees/[employeeId]/assets/allocate`
- `POST /api/tenant/employees/[employeeId]/assets/replace`
- `POST /api/tenant/employees/[employeeId]/assets/deallocate`
- `GET /api/tenant/employees/[employeeId]/assets/history`

Required ESS API surfaces:
- `GET /api/ess/profile/assets`
- `GET /api/ess/profile/assets/history`

Required UI surfaces:
- settings entry labeled `Asset Master` under tenant settings
- employee detail tab `Assets` at `/app/employees/[employeeId]`
- ESS profile tab `Assets` at `/ess/profile`
- asset-master table columns include at least:
  - asset identity (`asset_name`, `asset_code`, category)
  - current status
  - current allocation snapshot (employee + allocation date) when allocated
  - image count
  - row actions
- asset-master must provide:
  - status filter
  - search
  - sorting controls (minimum one sortable dimension from `updated_at` / `asset_name` / `status`)
  - paginated navigation for larger datasets
- ESS assets tab must provide:
  - assigned-assets table
  - asset-history table
  - client-side search and status filters with `Apply filters` and `Reset`
  - image view action for rows that have uploaded asset images

## 5. Business Rules
- all asset data is tenant-scoped
- only tenant admin can create, edit, archive, allocate, replace, or deallocate assets in v1
- each asset may have zero or more images
- asset image uploads must be tenant-scoped and tied to asset ownership
- max image count per asset in v1: `10`
- allowed image mime types in v1: `image/jpeg`, `image/png`, `image/webp`
- `available` assets can be newly allocated
- legacy status aliases are normalized to canonical statuses during import and migration workflows
- `allocated` assets cannot be allocated again until returned/deallocated/replaced
- archived assets may be restored by tenant admin
- archived assets must not be editable until restored
- replacement must atomically:
  - mark old allocation as `replaced`
  - set old asset status to `available` or `under_maintenance` based on input
  - create new active allocation for replacement asset
  - set replacement asset status to `allocated`
- deallocation must set allocation status to `returned` and stamp `actual_return_date`
- asset history must remain immutable after event creation
- archived assets cannot receive new allocations
- ESS user can only view own assets and own history
- unresolved legacy owner names must not auto-create allocations; keep those assets unallocated until explicit override mapping is approved

## 6. Failure Cases
- duplicate `asset_code` or serial conflict per tenant -> conflict
- cross-tenant asset or employee lookup -> not found
- uploading unsupported image type or oversized image -> validation error
- exceeding max image count per asset -> conflict/validation error
- allocating already allocated/archived/retired asset -> conflict
- replacing with unavailable asset -> conflict
- deallocating non-active allocation -> conflict
- unauthorized management attempt -> forbidden
- ESS user requesting another employee asset history -> not found/forbidden by resource pattern

## 7. Audit Requirements
Audit events required for:
- asset created
- asset updated
- asset archived
- asset allocated to employee
- asset replaced
- asset deallocated/returned
- asset status changed (including maintenance/retired transitions)
- asset restored

## 8. Tests Required
- tenant admin can create asset with valid unique code
- tenant admin can create asset with multiple images in one request
- tenant admin can add/remove/reorder images on existing asset
- duplicate asset code is rejected per tenant
- tenant admin can update and archive asset
- tenant admin can restore archived asset
- archived asset cannot be edited until restored
- tenant admin can allocate available asset to employee
- allocated asset cannot be allocated to second employee
- replace flow updates old and new allocations atomically
- deallocation stamps return date and updates statuses correctly
- tenant asset-master list returns allocation snapshot for allocated rows
- tenant asset-master filter/sort/pagination contracts return stable scoped results
- employee detail `Assets` tab returns current and historical records
- ESS employee can only view own assigned assets and history
- ESS assets tab filter/search behavior is applied correctly on assigned-assets and history tables
- ESS employee can open and preview uploaded asset images from assigned-assets and history rows
- cross-tenant access to assets and histories is rejected
- legacy allocation onboarding applies only matched/override-resolved current-owner rows and skips unresolved rows safely

## 9. SSOT Rule
Asset-management code must follow this contract and remain compatible with employee, ESS, and tenant-settings ownership boundaries.

## 10. Implementation Notes
- use transactional writes (`prisma.$transaction`) for allocate, replace, and deallocate to guarantee consistency between asset status and allocation rows
- store image binaries in object storage; persist only image metadata in `asset_images`
- ensure image mutations in asset edit are transactional with metadata updates when both happen in one request
- model history as append-only `employee_asset_events` so audits and timeline views scale without mutating historical rows
- support server-side pagination and filtering for:
  - asset master list by status/category/search
  - employee asset history by date range and status
- prefer soft-archive (`archived_at`) over hard delete for compliance and historical references
- enforce idempotency keys on allocate/replace/deallocate write endpoints to avoid duplicate actions from retries
- include optimistic concurrency guard (`updated_at` or version column) for high-contention asset updates
- keep category initially free-text with optional future migration to `asset_categories` lookup table if tenants demand governed catalogs
- design API contracts so future employee-initiated request/return workflows can be added without breaking v1 admin-driven lifecycle
- legacy migration execution order:
  - Phase 1: import asset master only (no allocation rows written)
  - Phase 2: map current-owner names against tenant employees
  - Phase 3: apply allocations for matched/override-resolved rows only
  - unresolved rows remain unallocated with legacy owner text preserved
- canonical status migration completion:
  - tenant `karuyaki` (`cmp27ofpx0005uugg6acdg6ux`) normalized on May 29, 2026
  - legacy status rows after normalization: `0`
- operational scripts:
  - `npm run assets:master:import`
  - `npm run assets:owners:map`
  - `npm run assets:owners:prepare`
  - `npm run assets:owners:apply`
