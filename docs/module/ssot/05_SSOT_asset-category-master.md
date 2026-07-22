# SSOT - asset-category-master Module
## Status: Implemented and Extended; live backfill and hardening pending

**Module:** `asset-category-master`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped asset category master records and category-driven asset tag generation rules.

It owns:
- canonical asset category records for each tenant
- category name and category code governance
- category-level generation templates
- category-level running counter rules for generated asset tags
- validation and lifecycle of active vs archived categories

It does not own:
- asset inventory lifecycle
- asset allocation, replacement, or deallocation
- asset image upload behavior
- procurement, purchase-order, or accounting workflows
- vendor identity lifecycle

## 2. v1 Scope
Asset Category Master in v1 supports:
- tenant-admin category listing
- tenant-admin category creation
- tenant-admin category update
- tenant-admin category archive/restore
- auto-generation rules for asset tags during asset creation
- downstream category selection from Asset Master

Tenant/admin behavior:
- tenant admin can create reusable categories such as `Mouse`, `Keyboard`, or `Laptop`
- tenant admin can define a unique category code such as `MOU`, `KEY`, or `LAP`
- tenant admin can define a generation template such as `UJB/{categoryCode}/{counter}`
- tenant admin can define counter padding such as `4` for values like `0001`
- tenant admin can keep categories tenant-scoped
- tenant admin can archive categories so they are not selectable for new assets
- tenant admin can search categories by name or code from the category-master table

Explicitly deferred unless later approved:
- category-specific approval workflows
- category-specific depreciation rules
- multi-sequence templates per category
- user-defined scripting/advanced expression engine for templates

## 3. Data Ownership

Primary tables:
- `asset_categories`

Referenced by downstream tables:
- `assets.asset_category_id`

Minimum `asset_categories` fields:
- `id`
- `tenant_id`
- `category_name`
- `category_code`
- `generation_template`
- `counter_next_value`
- `counter_padding`
- `is_active`
- `archived_at`
- `created_at`
- `updated_at`

Recommended optional fields:
- `description`
- `prefix_label`
- `notes`

Required uniqueness constraints:
- unique active `category_name` per `tenant_id` (case-insensitive)
- unique active `category_code` per `tenant_id` (case-insensitive)

Required indexes for scale:
- `(tenant_id, category_name)` on `asset_categories`
- `(tenant_id, category_code)` on `asset_categories`
- `(tenant_id, is_active, updated_at)` on `asset_categories`
- `(tenant_id, archived_at)` on `asset_categories`

Minimum downstream asset rules:
- assets may continue to preserve denormalized display values such as `asset_category` and generated `asset_tag`
- `asset_code` may mirror `asset_tag` for backward compatibility while `asset_tag` remains the user-facing identifier
- canonical category relationship for governed categories must be stored as `asset_category_id`

## 4. Interface Contracts

Required behaviors:
- `listAssetCategories(tenantId, { search, includeArchived }, ctx)`
- `getAssetCategoryById(categoryId, tenantId, ctx)`
- `createAssetCategory(input, ctx)`
- `updateAssetCategory(input, ctx)`
- `archiveAssetCategory(categoryId, tenantId, ctx)`
- `restoreAssetCategory(categoryId, tenantId, ctx)`
- `previewGeneratedAssetIdentifier(categoryId, tenantId, ctx)` if preview is exposed in UI
- `generateAssetIdentifierForCreate(categoryId, tenantId, ctx)` for transactional asset creation

Required tenant API surfaces:
- `GET /api/tenant/asset-categories`
- `POST /api/tenant/asset-categories`
- `GET /api/tenant/asset-categories/[categoryId]`
- `PATCH /api/tenant/asset-categories/[categoryId]`
- `DELETE /api/tenant/asset-categories/[categoryId]`
- `POST /api/tenant/asset-categories/[categoryId]/restore`
- `GET /api/tenant/asset-categories/[categoryId]/preview-code` (implemented; returns a non-consuming preview for active categories)

Required UI surfaces:
- settings entry labeled `Asset Category Master` under tenant settings
- category-master table with at least:
  - category name
  - category code
  - generation template
  - next counter value
  - active/archived status
  - row actions
- category-master filters use the Asset Master filter treatment:
  - case-insensitive search by category name or category code
  - explicit `Apply filters` action
  - explicit `Reset` action
- category create/edit form with at least:
  - category name
  - category code
  - generation template
  - counter padding
  - next counter value
  - description/notes if approved

Downstream integration contract:
- asset-management must use category master as the source of truth for governed category selection
- generated asset tag must be allocated only on successful asset creation transaction
- `asset_code` should mirror the generated asset tag for compatibility, but the UI should treat asset tag as the canonical display value
- category archive must not invalidate historical asset records already linked to that category
- archived categories must not be selectable for new asset creation by default

## 5. Business Rules
- all category master data is tenant-scoped
- only tenant admin can create, edit, archive, or restore asset categories in v1
- category name is the canonical human-readable identity of a category
- category code is the canonical short code used in generation templates
- generation templates must support at least `{categoryCode}` and `{counter}` placeholders in v1
- implementation may support fixed literals such as `UJB/` before placeholders
- counter must be maintained per category per tenant
- counter must advance only after successful asset creation commit
- counter allocation must be transactional to prevent duplicate generated asset tags under concurrency
- archived categories must not be selectable for new assets
- archived categories may remain visible on historical asset records
- duplicate category creation by case-only variation must be rejected
- category list search must remain tenant-scoped and must not change archived-category eligibility for new asset creation
- generated asset identifiers should remain immutable after asset creation unless a dedicated admin correction flow is explicitly approved
- category rename or category code update must not silently rewrite historical asset identifiers already issued
- existing legacy assets may retain free-text category values and manual codes during migration
- if migration cannot confidently map a legacy category, preserve existing values until user cleanup or approved migration logic resolves them

## 6. Failure Cases
- duplicate category name per tenant -> conflict
- duplicate category code per tenant -> conflict
- invalid generation template -> validation error
- generation template missing required placeholders -> validation error
- cross-tenant category lookup -> not found
- unauthorized category maintenance attempt -> forbidden
- restore of non-archived category -> validation error
- downstream attempt to use archived category for new asset creation -> conflict/validation error
- concurrent generation collision due to missing transaction -> prohibited by implementation
- category search without tenant scope -> forbidden/not found

## 7. Audit Requirements
Audit events required for:
- asset category created
- asset category updated
- asset category archived
- asset category restored
- generated asset identifier issued during asset creation if audit model tracks numbering events
- category remap during approved migration scripts if automated backfill is executed

## 8. Tests Required
- tenant admin can create category with unique name and code
- duplicate category name is rejected case-insensitively per tenant
- duplicate category code is rejected case-insensitively per tenant
- invalid template without required placeholders is rejected
- tenant admin can update category metadata
- archived category is not selectable for new asset creation
- archived category remains visible on historical linked records
- tenant admin can restore archived category
- asset module can generate asset tag from category template on create
- concurrent asset creates under same category do not produce duplicate generated identifiers
- counter advances only after successful asset creation transaction
- legacy assets with free-text category and manual code remain readable during transition

## 9. SSOT Rule
Asset-category-master code must own canonical category identity and category-driven identifier generation rules for tenant-scoped asset records. Downstream modules may reference categories but must not redefine generation logic outside this contract.

## 10. Implementation Notes
- prefer soft archive using `archived_at`
- enforce tenant-scoped case-insensitive uniqueness for both `category_name` and `category_code`
- keep template engine intentionally small in v1:
  - required placeholder support: `{categoryCode}`, `{counter}`
  - optional future placeholders: `{year}`, `{month}`, `{tenantCode}`
- generate identifiers during asset create transaction, not at category selection time
- current implementation uses `asset_tag` as the canonical user-facing identifier and mirrors the generated value into `asset_code` for compatibility with legacy reads, imports, and exports
- current implementation exposes category search by name/code through the Asset Category Master filter bar and preserves the existing archived-category view
- current implementation exposes the optional identifier preview API without advancing the category counter
- database-level case-insensitive uniqueness, legacy backfill completion, and durable category audit coverage remain hardening gaps
- do not silently rewrite historical asset identifiers during category backfill
- recommended migration path:
  - Phase 1: introduce `asset_categories` and nullable `assets.asset_category_id`
  - Phase 2: backfill common free-text categories into master
  - Phase 3: switch new asset create/edit UI to category selector
  - Phase 4: enable transactional code generation for new assets
  - Phase 5: preserve historical manual codes as issued
  - Phase 6: run governed asset identifier cleanup to align `asset_tag` and `asset_code` for governed rows
