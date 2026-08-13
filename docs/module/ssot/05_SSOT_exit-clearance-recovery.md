# SSOT - exit-clearance-recovery Module
## Status: Implemented

**Module:** `exit-clearance-recovery`  
**Depends On:** `05_SSOT_exit.md`, `05_SSOT_asset-management.md`, `05_SSOT_document-management.md`

## 1. Purpose
Owns the Exit Case clearance checklist across asset recovery, department no-dues, and access deprovisioning.

## 2. UI and checklist model
Each tab presents one card per checklist item. A card shows item details, all attached evidence, an internal note, and status. Evidence can contain multiple documents. Saving a note and marking a card complete are independent actions.

## 3. Asset recovery
- An allocated company asset is listed in Asset recovery.
- Evidence, recovery notes, and completion are recorded against its clearance item.
- Deallocation is a separate explicit button/action from completion.
- Only successful deallocation returns the asset to the available inventory pool.

## 4. Department and access clearance
- Department no-dues cards record the department outcome, evidence, and note.
- Access deprovision cards record system-access removal, evidence, and note.
- HRMS Attendance is an access item in the same access card list and is completed there; it must be complete before exit closure if mandatory.

## 5. Rules and tests
- Status does not change from not started merely because evidence or a note is added.
- Required cards must be complete before clearance completes.
- Evidence and notes are tenant- and exit-case-scoped and audited.
- Clearance completion requires all mandatory asset, department, and access items.
