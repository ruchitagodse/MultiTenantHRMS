# Asset Settings vs Legacy Sheet Field Mapping

## Purpose

This document maps the legacy sheet columns from `UJustCreate Asset Master File(UJustCreate Asset Master).csv` against the current `/app/settings/assets` implementation.

The goal is to agree on field coverage before making any database changes.

## Current tabs in `/app/settings/assets`

The current settings page exposes these four tabs:

| Tab | Current purpose |
| --- | --- |
| `Asset Master` | Core asset record, asset tag generation, vendor link, financial details, warranty, rental, AMC, assignment flow, images |
| `Asset Category Master` | Governed asset category names, codes, and generated asset tag rules |
| `Common Space` | Shared non-employee locations used for asset allocation |
| `Vendor Master` | Canonical vendor identity and vendor contact/commercial details |

## Mapping summary

Legend:

- `Covered` = field is already captured in the current product
- `Partial` = field exists but the behavior is not a 1:1 match with the sheet
- `Missing` = not currently captured from the settings UI
- `Do not add` = intentionally replaced by the current normalized model

| Legacy sheet column | Current place in product | Status | Recommendation |
| --- | --- | --- | --- |
| `Device/Equipment Photo` | Asset Master image upload/gallery | Covered | Keep as-is |
| `Item Type` | Asset Master `Item type` | Covered | Keep as-is |
| `Asset type` | Asset Category Master + selected category on Asset Master | Partial | Keep normalized as category master instead of free text |
| `Contents` | No UI field in Asset Master | Missing | Add to Asset Master if users still need this text field |
| `Asset Tag` | Generated asset tag in Asset Master | Covered | Keep generated approach |
| `Asset Description` | Asset Master `Asset name` and `Description` | Partial | Confirm whether legacy description maps to `Asset name`, `Description`, or both |
| `Owner` | No UI field; vendor identity is now normalized through Vendor Master | Do not add | Do not restore free-text owner unless there is a new business meaning for it |
| `Status` | Asset Master `Status` plus lifecycle history | Covered | Keep as-is |
| `Current user` | Derived from current employee allocation, not free text | Partial | Keep derived if this should reflect actual allocation |
| `Previous user` | Derived from allocation history, not free text | Partial | Keep derived if this should reflect actual lifecycle history |
| `Manufacturer` | Asset Master `Manufacturer` | Covered | Keep as-is |
| `Model` | Asset Master `Model` | Covered | Keep as-is |
| `Colour` | Backend can parse it, but no Asset Master UI field | Missing | Add `Color/Colour` field if this matters operationally |
| `Serial number` | Asset Master `Serial number` | Covered | Keep as-is |
| `Purchase date/ Use Date` | Asset Master `Procured on` | Partial | Keep, but confirm final label |
| `Purchase / Rental price` | Asset Master `Cost` | Covered | Keep as-is |
| `Order Number` | Backend can parse it, but no Asset Master UI field | Missing | Add if procurement reference is required |
| `is` | Asset Master `Condition` (`working`, `repaired`, `not_working`, `unknown`) | Partial | Rename in mapping as legacy `is = condition/working state` |
| `Vendor Details` | Backend can parse it, but no Asset Master UI field | Missing | Decide whether to add as asset-specific vendor note or retire it |
| `Asset Specifications` | Backend can parse it, but no Asset Master UI field | Missing | Add multiline `Specifications` field if users rely on it |
| `H1` | Blank/unnamed legacy column | Do not add | Ignore unless the business identifies a real meaning |
| `Maintenance History` | Asset lifecycle maintenance log | Partial | Keep as structured lifecycle events, not a flat text field |
| `Disposal Information` | Asset lifecycle disposal log | Partial | Keep as structured lifecycle events, not a flat text field |
| `Remarks` | Backend can parse it, but no Asset Master UI field | Missing | Add multiline `Remarks` field if users need free-form notes |

## Recommended interpretation of the biggest gaps

### 1. Fields that should probably be added to Asset Master

These look like genuine missing fields from the current UI and can be reviewed for future schema work:

- `Contents`
- `Colour`
- `Order Number`
- `Asset Specifications`
- `Remarks`

Potentially also:

- `Vendor Details`

This one needs a business decision first because the current direction is to use `Vendor Master` for vendor identity, not free-text vendor data.

### 2. Fields that should probably stay derived, not editable

These are better represented by live workflow data than by manual text entry:

- `Current user`
- `Previous user`
- `Maintenance History`
- `Disposal Information`

### 3. Fields that should probably remain normalized

These were intentionally improved from legacy flat-sheet behavior:

- `Asset type` should remain tied to `Asset Category Master`
- `Owner` should not come back as a free-text field if it only means vendor/asset ownership text

This matches the current product direction already documented in:

- `docs/module/ssot/05_SSOT_asset-management-imporvement.md`
- `docs/module/ssot/05_SSOT_vendor-master.md`

## Proposed approval checklist before DB work

Use this as the next-step decision list:

- Confirm whether `Asset Description` should remain split across `Asset name` and `Description`
- Confirm whether `Purchase date/ Use Date` should be labeled `Procured on`, `Purchase date`, or `Use date`
- Confirm whether `Contents` is still needed as a separate field
- Confirm whether `Colour` is needed
- Confirm whether `Order Number` is needed
- Confirm whether `Vendor Details` should exist alongside Vendor Master
- Confirm whether `Asset Specifications` is needed as a multiline field
- Confirm whether `Remarks` is needed as a multiline field
- Confirm that `Current user` and `Previous user` should stay derived from allocation history
- Confirm that maintenance and disposal should stay as lifecycle logs rather than flat text columns

## Suggested next move after approval

If the field list is approved, the implementation should be split into three passes:

1. UI pass
   Add only the approved fields to `Asset Master`.

2. API and service pass
   Wire the approved fields through request parsing, validation, service input, and read models.

3. Database pass
   Add only the fields that are still missing from persistence after the approved UI/API shape is finalized.

## Approved shortlist from review

The currently agreed missing fields to carry forward are:

- `Contents`
- `Colour`
- `Order Number`
- `Asset Specifications`
- `Remarks`

These should be treated as the approved gap list for the next implementation step unless the review changes again.
