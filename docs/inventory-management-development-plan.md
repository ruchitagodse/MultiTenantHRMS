# Inventory Management Development Plan

## Status
Working implementation plan aligned to:
- `docs/module/ssot/05_SSOT_inventory-management.md`
- `docs/module/ssot/05_SSOT_asset-management.md`
- `docs/module/ssot/05_SSOT_vendor-master.md`
- `docs/04B_MODULE_BREAKDOWN.md`
- `docs/04D_RTM.md`

This document is the step-by-step delivery checklist for implementing the tenant-scoped Inventory Management module as a quantity-based stock system that remains separate from Asset Management.

## Goal
Create a tenant-scoped Inventory Management module for stock-based items such as stationery, pantry items, toner, onboarding kits, and other quantity-managed materials.

The implementation must:
- keep inventory data tenant-scoped
- keep inventory-management separate from asset-management responsibilities
- support item master create, update, archive, and restore
- support transaction-based quantity changes only
- prevent negative stock in v1
- provide low-stock visibility when `current_quantity <= minimum_threshold`
- preserve append-only inventory movement history
- block new transactions on archived inventory items

## Delivery Rule
We will implement this in reviewable stages.

Do not start the next stage until the current stage is complete and verified.

Each stage should include:
- schema changes where needed
- service logic
- API routes
- UI work if needed for that stage
- tests
- migration or rollout notes if applicable

## Stage 0: Lock The Contract
Goal:
Make sure the implementation target is clear before writing code.

Decisions locked from SSOT:
- `inventory-management` is a standalone module and not an extension of `asset-management`
- inventory owns quantity stock and movement history; asset-management owns identifiable units, lifecycle, and allocation
- canonical transaction types are `opening_balance`, `stock_in`, `stock_out`, `adjustment_in`, `adjustment_out`, `damaged`, and `returned`
- v1 keeps the non-negative stock rule
- archived inventory items cannot receive new transactions
- low-stock uses `current_quantity <= minimum_threshold`
- `item_code` uniqueness is required per tenant for active inventory items
- opening stock on create will be represented by an `opening_balance` transaction when supplied
- vendor linkage remains optional and reuses Vendor Master when enabled
- audit events are required for create, update, archive, restore, and transaction recording

Tasks:
- [ ] Reconfirm `inventory-management` is a new standalone module and not an extension of `asset-management`
- [ ] Reconfirm v1 ownership boundaries:
  inventory owns quantity stock and movement history
  asset-management owns identifiable units, lifecycle, and allocation
- [ ] Reconfirm the required item master fields from SSOT
- [ ] Reconfirm canonical transaction types:
  `opening_balance`, `stock_in`, `stock_out`, `adjustment_in`, `adjustment_out`, `damaged`, `returned`
- [ ] Reconfirm non-negative stock rule for v1
- [ ] Reconfirm archived inventory items cannot receive new transactions
- [ ] Reconfirm low-stock logic as `current_quantity <= minimum_threshold`
- [ ] Reconfirm `item_code` uniqueness is required per tenant for active inventory items
- [ ] Decide create-flow behavior for opening balance:
  either allow optional opening quantity during item creation and write an `opening_balance` transaction
  or require a separate transaction after item creation
- [ ] Reconfirm vendor linkage remains optional and reuses Vendor Master if enabled
- [ ] Reconfirm audit events required for create, update, archive, restore, and transaction recording

Exit criteria:
- The SSOT and implementation plan agree on behavior
- No open product ambiguity blocks coding

## Stage 1: Database And Schema
Goal:
Add the inventory data model and persistence rules.

Tasks:
- [ ] Add `InventoryItem` model mapped to `inventory_items`
- [ ] Add `InventoryTransaction` model mapped to `inventory_transactions`
- [ ] Add tenant ownership columns on both models
- [ ] Add all required inventory item fields:
  `item_name`, `item_code`, `category`, `unit_of_measure`, `current_quantity`, `minimum_threshold`, `reorder_quantity`, `storage_location`, `vendor_id`, `description`, `is_active`, `archived_at`, `created_at`, `updated_at`
- [ ] Add all required inventory transaction fields:
  `inventory_item_id`, `transaction_type`, `quantity`, `balance_after`, `transaction_date`, `notes`, `vendor_id`, `reference_type`, `reference_id`, `actor_membership_id`, `created_at`
- [ ] Add enum for transaction types if that matches current Prisma conventions
- [ ] Add relation from inventory item to vendor if vendor linkage is enabled in v1
- [ ] Add relation from transaction to vendor if transaction-level vendor capture is enabled
- [ ] Add relation from transaction to actor membership if available in current schema patterns
- [ ] Add required indexes:
  `(tenant_id, item_name)`
  `(tenant_id, item_code)`
  `(tenant_id, current_quantity, minimum_threshold)`
  `(tenant_id, inventory_item_id, transaction_date)`
- [ ] Add uniqueness enforcement for active `item_code` within a tenant
- [ ] Decide and implement a safe Prisma/database strategy for active-only uniqueness with archives
  - Prisma-friendly shadow `active_item_code` key plus unique constraint on `(tenant_id, active_item_code)` is the rollout strategy so `db push` can enforce active-only uniqueness without a custom migration system

Acceptance checks:
- [ ] Inventory items are tenant-scoped at the database level
- [ ] Inventory transactions are tenant-scoped at the database level
- [ ] Duplicate active item code cannot be inserted for the same tenant
- [ ] Archived inventory items can remain queryable historically
- [ ] Schema supports append-only transaction history

## Stage 2: Service Layer Foundation
Goal:
Implement the canonical inventory behavior behind the API.

Tasks:
- [ ] Create `src/modules/inventory-management`
- [ ] Add inventory validation schemas for item create, item update, archive, restore, and transaction create
- [ ] Implement `listInventoryItems(tenantId, filters, ctx)`
- [ ] Implement `getInventoryItemById(itemId, tenantId, ctx)`
- [ ] Implement `createInventoryItem(input, ctx)`
- [ ] Implement `updateInventoryItem(input, ctx)`
- [ ] Implement `archiveInventoryItem(itemId, tenantId, ctx)`
- [ ] Implement `restoreInventoryItem(itemId, tenantId, ctx)`
- [ ] Implement `listInventoryTransactions(itemId, tenantId, ctx, filters?)`
- [ ] Implement `listLowStockItems(tenantId, ctx)`
- [ ] Implement shared tenant-admin authorization guard for inventory maintenance
- [ ] Implement cross-tenant protection in every lookup path
- [ ] Enforce archive and restore state validation
- [ ] Enforce active-item uniqueness for `item_code`

Acceptance checks:
- [ ] Inventory item CRUD works as a tenant-scoped service contract
- [ ] Cross-tenant lookups fail safely
- [ ] Archived items can be restored only from archived state
- [ ] Inventory service remains separate from asset-management service logic

## Stage 3: Transaction Engine And Stock Rules
Goal:
Implement the append-only stock movement engine safely.

Tasks:
- [ ] Implement `createInventoryTransaction(input, ctx)`
- [ ] Normalize transaction quantity rules per type
- [ ] Enforce allowed transaction types only
- [ ] Compute next balance from `current_quantity`
- [ ] Reject transactions that would drive stock below zero
- [ ] Block transactions for archived inventory items
- [ ] Update `current_quantity` only inside a database transaction
- [ ] Persist `balance_after` on every inventory transaction row
- [ ] Require notes for adjustment transactions where practical
- [ ] Keep transaction history append-only after creation
- [ ] Support `opening_balance` as an auditable first stock event
- [ ] Support vendor reference capture on transactions if enabled
- [ ] Support reference metadata fields for future linkage without expanding v1 scope

Acceptance checks:
- [ ] `stock_in` increases stock correctly
- [ ] `stock_out` decreases stock correctly
- [ ] `adjustment_in` and `adjustment_out` update stock correctly
- [ ] `damaged` and `returned` behave according to signed stock rules
- [ ] `balance_after` is always accurate at write time
- [ ] Negative resulting stock is rejected
- [ ] Historical transaction rows are never mutated as part of normal flow

## Stage 4: Tenant APIs
Goal:
Expose inventory-management through tenant routes.

Tasks:
- [ ] Add `GET /api/tenant/inventory`
- [ ] Add `POST /api/tenant/inventory`
- [ ] Add `GET /api/tenant/inventory/[itemId]`
- [ ] Add `PATCH /api/tenant/inventory/[itemId]`
- [ ] Add `DELETE /api/tenant/inventory/[itemId]`
- [ ] Add `POST /api/tenant/inventory/[itemId]/restore`
- [ ] Add `GET /api/tenant/inventory/[itemId]/transactions`
- [ ] Add `POST /api/tenant/inventory/[itemId]/transactions`
- [ ] Add `GET /api/tenant/inventory/low-stock`
- [ ] Map route validation cleanly to the service layer
- [ ] Return stable payload shapes for list, detail, transaction history, and low-stock views
- [ ] Add consistent error handling for validation errors, conflicts, forbidden actions, and not-found cases

Acceptance checks:
- [ ] API responses are tenant-scoped
- [ ] Unauthorized maintenance is rejected
- [ ] Archived item transaction attempts return the correct failure shape
- [ ] Low-stock endpoint returns only items at or below threshold

## Stage 5: Settings Navigation And Inventory List UI
Goal:
Add the visible tenant UI entry point for inventory management.

Tasks:
- [ ] Add a separate `Inventory` entry under tenant settings
- [ ] Keep `Asset Master` and `Inventory` as distinct navigation items
- [ ] Update any asset-side copy that still uses “inventory” to mean “available assets”
- [ ] Add inventory page shell and server-side initial data loader
- [ ] Build inventory list/table with required columns:
  item name, item code, category, unit of measure, current quantity, minimum threshold, stock status, row actions
- [ ] Add search and filter support for the inventory list
- [ ] Add archived and active visibility handling
- [ ] Add low-stock badge, filter, or highlighted view
- [ ] Show clear empty states and error states

Acceptance checks:
- [ ] Inventory is visible as a separate module in tenant settings
- [ ] UI clearly distinguishes assets from quantity stock
- [ ] Low-stock items are easy to identify
- [ ] Archived items are labeled and handled correctly

## Stage 6: Inventory Item Create/Edit UX
Goal:
Let tenant admins manage inventory item master data safely.

Tasks:
- [ ] Build inventory item create form
- [ ] Build inventory item edit form
- [ ] Include required fields:
  item name, item code, category, unit of measure, minimum threshold, reorder quantity, storage location, vendor, description
- [ ] Decide whether initial opening stock is captured during create
- [ ] If opening stock is captured during create, persist it by writing an `opening_balance` transaction rather than direct quantity mutation
- [ ] Add archive action
- [ ] Add restore action
- [ ] Validate required fields and numeric ranges in UI and service
- [ ] Ensure archived items cannot be edited into an invalid operational state

Acceptance checks:
- [ ] Tenant admin can create inventory item with valid metadata
- [ ] Duplicate code conflicts are handled clearly
- [ ] Archive and restore work from the UI
- [ ] Opening stock behavior matches the agreed contract

## Stage 7: Transaction UX And Movement History
Goal:
Provide a safe stock update workflow and a full audit-facing movement view.

Tasks:
- [ ] Build stock transaction form for an inventory item
- [ ] Include transaction type, quantity, date, and notes
- [ ] Show current stock before transaction entry
- [ ] Show projected result where practical before submit
- [ ] Block transaction actions in the UI for archived items
- [ ] Build transaction history list for each inventory item
- [ ] Show transaction type, quantity, balance after, date, notes, vendor, actor, and references where available
- [ ] Order history in a stable, auditable way
- [ ] Keep history read-only after write

Acceptance checks:
- [ ] Tenant admin can record opening, in, out, damaged, returned, and adjustment events
- [ ] Movement history is visible per item
- [ ] Archived items show history but do not allow new transactions
- [ ] Users can understand why an item is low stock from its movement history

## Stage 8: Audit, Reporting Hooks, And Hardening
Goal:
Make the module production-safe and aligned with platform standards.

Tasks:
- [ ] Add audit events for inventory item created
- [ ] Add audit events for inventory item updated
- [ ] Add audit events for inventory item archived
- [ ] Add audit events for inventory item restored
- [ ] Add audit events for stock-in recorded
- [ ] Add audit events for stock-out recorded
- [ ] Add audit events for adjustment recorded
- [ ] Decide whether `damaged` and `returned` map to dedicated audit event labels or shared stock event categories
- [ ] Confirm inventory payloads use existing shared error and auth patterns
- [ ] Review performance of low-stock queries and transaction history queries
- [ ] Review whether list and history endpoints need pagination in v1

Acceptance checks:
- [ ] Audit trail exists for required inventory actions
- [ ] Low-stock query remains efficient
- [ ] Transaction history remains stable and readable
- [ ] No inventory rule is silently enforced only in UI

## Stage 9: Tests And Verification
Goal:
Prove the contract holds before we mark the module complete.

Tests to add:
- [ ] Tenant admin can create inventory item with unique code
- [ ] Duplicate inventory item code is rejected per tenant
- [ ] Tenant admin can update inventory item metadata
- [ ] Tenant admin can archive and restore inventory item
- [ ] `stock_in` increases current quantity correctly
- [ ] `stock_out` decreases current quantity correctly
- [ ] `adjustment_in` and `adjustment_out` update quantity correctly
- [ ] Negative resulting stock is rejected
- [ ] Low-stock list returns items where quantity is at or below threshold
- [ ] Archived items cannot receive new transactions
- [ ] Cross-tenant inventory access is rejected
- [ ] Inventory history returns append-only transaction records in stable order
- [ ] Unauthorized inventory maintenance is rejected
- [ ] Item create with optional opening balance produces a transaction instead of a silent quantity write

Manual verification:
- [ ] Create a new inventory item from settings
- [ ] Record opening balance
- [ ] Record stock in
- [ ] Record stock out
- [ ] Record damaged or adjustment out that reaches threshold
- [ ] Verify low-stock UI becomes visible
- [ ] Archive the item and verify transactions are blocked
- [ ] Restore the item and verify transactions are allowed again

Acceptance checks:
- [ ] Automated coverage exists for the core SSOT rules
- [ ] Manual flow matches expected tenant-admin UX
- [ ] No asset-management regression is introduced by the new module

## Stage 10: Final Review And Handoff
Goal:
Freeze the implementation contract and mark it ready for normal use.

Tasks:
- [ ] Review against `docs/module/ssot/05_SSOT_inventory-management.md`
- [ ] Review against `docs/module/ssot/05_SSOT_asset-management.md`
- [ ] Review against `docs/module/ssot/05_SSOT_vendor-master.md` if vendor linkage is active
- [ ] Confirm settings navigation and terminology are clean
- [ ] Confirm data model, API, UI, validation, and business rules all match the SSOT
- [ ] Confirm any deviation was documented before merge
- [ ] Mark implementation complete only after tests pass

Exit criteria:
- Inventory Management works as a tenant-scoped quantity-stock module
- Asset Management remains focused on identifiable units and lifecycle/allocation
- Low-stock visibility works
- Inventory transaction history is auditable and append-only
- The implementation matches the SSOT

## Working Checklist
Use this as the short day-to-day execution list.

- [ ] Stage 0 contract locked
- [ ] Stage 1 schema landed
- [ ] Stage 2 service foundation landed
- [ ] Stage 3 transaction engine landed
- [ ] Stage 4 APIs landed
- [ ] Stage 5 settings and list UI landed
- [ ] Stage 6 item create/edit UX landed
- [ ] Stage 7 transaction UX and history landed
- [ ] Stage 8 audit and hardening landed
- [ ] Stage 9 tests and verification landed
- [ ] Stage 10 review complete

## Notes
- Keep implementation changes small and reviewable.
- Do not merge inventory logic into `asset-management`.
- Prefer transactional quantity updates over direct balance edits.
- Keep movement history append-only.
- If active-only uniqueness for archived records needs a database-specific workaround, document that decision clearly before merge.
- Clean up residual asset UI wording that still uses “inventory” to describe available assets.
