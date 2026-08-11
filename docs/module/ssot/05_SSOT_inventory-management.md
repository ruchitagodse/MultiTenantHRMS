# SSOT - inventory-management Module
## Status: Implemented (owner-confirmed 10-Aug-2026; reconciled from Proposed)

**Module:** `inventory-management`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped quantity-based inventory items and stock movement workflows.

It owns:
- inventory item master create/update/list/archive behavior
- quantity tracking for stock-managed items
- stock-in, stock-out, and adjustment transactions
- minimum-threshold tracking and low-stock alert behavior
- inventory movement history and audit visibility

It does not own:
- per-unit employee asset allocation
- asset lifecycle, repair, disposal, or acknowledgement workflows
- procurement purchase-order lifecycle
- accounting valuation or depreciation workflows
- vendor master lifecycle, though it may reference vendor records

## 2. v1 Scope
Inventory Management in v1 supports:
- inventory item master
- stock quantity tracking
- stock-in transactions
- stock-out transactions
- stock adjustment transactions
- low-stock threshold alerts in UI
- per-item stock movement history
- search, filters, and basic inventory status visibility

Tenant/admin behavior:
- tenant admin can create reusable inventory items
- tenant admin can edit inventory item metadata
- tenant admin can archive inventory items that are no longer active
- tenant admin can increase stock through stock-in
- tenant admin can reduce stock through stock-out
- tenant admin can correct stock using adjustment transactions
- tenant admin can see low-stock items when quantity reaches minimum threshold
- tenant admin can inspect full stock movement history per item

Explicitly deferred unless later approved:
- purchase requisition workflow
- vendor invoice and procurement approval flow
- batch/lot management
- expiry tracking
- barcode/QR scanning
- branch-to-branch transfer workflow
- reservation workflow

## 3. Data Ownership

Primary tables:
- `inventory_items`
- `inventory_transactions`

Optional future referenced tables:
- `inventory_categories`
- `vendors`

Minimum `inventory_items` fields:
- `id`
- `tenant_id`
- `item_name`
- `item_code`
- `category` (free-text in v1 unless category master is approved later)
- `unit_of_measure`
- `current_quantity`
- `minimum_threshold`
- `reorder_quantity` (optional)
- `storage_location` (optional)
- `vendor_id` (optional)
- `description` (optional)
- `is_active`
- `archived_at`
- `created_at`
- `updated_at`

Minimum `inventory_transactions` fields:
- `id`
- `tenant_id`
- `inventory_item_id`
- `transaction_type`
- `quantity`
- `balance_after`
- `transaction_date`
- `notes` (optional)
- `vendor_id` (optional)
- `reference_type` (optional)
- `reference_id` (optional)
- `actor_membership_id`
- `created_at`

Canonical `transaction_type` values for v1:
- `opening_balance`
- `stock_in`
- `stock_out`
- `adjustment_in`
- `adjustment_out`
- `damaged`
- `returned`

Required uniqueness constraints:
- unique active `item_code` per `tenant_id`

Required indexes for scale:
- `(tenant_id, item_name)` on `inventory_items`
- `(tenant_id, item_code)` on `inventory_items`
- `(tenant_id, current_quantity, minimum_threshold)` on `inventory_items`
- `(tenant_id, inventory_item_id, transaction_date)` on `inventory_transactions`

## 4. Interface Contracts

Required behaviors:
- `listInventoryItems(tenantId, filters, ctx)`
- `getInventoryItemById(itemId, tenantId, ctx)`
- `createInventoryItem(input, ctx)`
- `updateInventoryItem(input, ctx)`
- `archiveInventoryItem(itemId, tenantId, ctx)`
- `restoreInventoryItem(itemId, tenantId, ctx)`
- `createInventoryTransaction(input, ctx)`
- `listInventoryTransactions(itemId, tenantId, ctx, filters?)`
- `listLowStockItems(tenantId, ctx)`

Required tenant API surfaces:
- `GET /api/tenant/inventory`
- `POST /api/tenant/inventory`
- `GET /api/tenant/inventory/[itemId]`
- `PATCH /api/tenant/inventory/[itemId]`
- `DELETE /api/tenant/inventory/[itemId]`
- `POST /api/tenant/inventory/[itemId]/restore`
- `POST /api/tenant/inventory/[itemId]/transactions`
- `GET /api/tenant/inventory/[itemId]/transactions`
- `GET /api/tenant/inventory/low-stock`

Required UI surfaces:
- settings or operations entry labeled `Inventory`
- inventory list/table with at least:
  - item name
  - item code
  - category
  - unit of measure
  - current quantity
  - minimum threshold
  - stock status
  - row actions
- inventory item create/edit form with at least:
  - item name
  - item code
  - category
  - unit of measure
  - minimum threshold
  - reorder quantity
  - storage location
  - vendor
  - description
- stock update/transaction form with at least:
  - transaction type
  - quantity
  - date
  - notes

## 5. Business Rules
- all inventory data is tenant-scoped
- only tenant admin can create, edit, archive, restore, or transact inventory in v1
- inventory quantity should be changed through transactions, not unrestricted direct editing
- `current_quantity` is the effective stock balance for the item
- `balance_after` must reflect the post-transaction quantity at the time of write
- stock quantity must never become negative unless an explicitly approved negative-stock policy is introduced later
- low-stock status is triggered when `current_quantity <= minimum_threshold`
- archived inventory items must not accept new stock transactions
- archived inventory items may remain visible in historical transaction views
- `item_code` must be unique per tenant for active items
- opening stock in v1 should be represented by `opening_balance` transaction, not silent quantity mutation
- adjustments must remain auditable and should require notes where practical
- inventory movement history must be append-only after transaction creation
- vendor reference is optional in v1 and should align with Vendor Master if used

## 6. Failure Cases
- duplicate item code per tenant -> conflict
- cross-tenant inventory lookup -> not found
- unauthorized inventory maintenance attempt -> forbidden
- archived item transaction attempt -> conflict
- stock-out or adjustment causing negative quantity -> validation error / conflict
- invalid transaction type -> validation error
- restore of non-archived item -> validation error

## 7. Audit Requirements
Audit events required for:
- inventory item created
- inventory item updated
- inventory item archived
- inventory item restored
- stock-in recorded
- stock-out recorded
- adjustment recorded

## 8. Tests Required
- tenant admin can create inventory item with unique code
- duplicate inventory item code is rejected per tenant
- tenant admin can update inventory item metadata
- tenant admin can archive and restore inventory item
- stock-in increases current quantity correctly
- stock-out decreases current quantity correctly
- adjustment updates quantity correctly
- negative resulting stock is rejected
- low-stock list returns items where quantity is at or below threshold
- archived items cannot receive new transactions
- cross-tenant inventory access is rejected
- inventory history returns append-only transaction records in stable order

## 9. SSOT Rule
Inventory-management code must own quantity-based stock behavior and low-stock alerts for tenant-scoped inventory items. Asset-management may coexist with this module, but asset lifecycle and per-unit tracking must remain outside this contract.

## 10. Implementation Notes
- keep inventory distinct from asset-management:
  - inventory = quantity-based stock
  - assets = identifiable units with lifecycle/allocation
- prefer transactional quantity changes over direct balance edits
- use database transactions when writing inventory transactions and updating `current_quantity`
- low-stock alerts may initially be UI-driven computed state rather than a separate notification engine
- keep category free-text in v1 unless category-governance demand justifies a separate inventory-category master later
- if vendor linkage is enabled, reuse Vendor Master rather than introducing duplicate vendor identity
