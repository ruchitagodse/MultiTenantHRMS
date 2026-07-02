# SSOT - offices Module
## Status: Implemented

**Module:** `offices`  
**Project:** UJustGrow  
**Depends On:** `module/ssot/05_SSOT_shared-platform.md`, `module/ssot/05_SSOT_tenant-resolution.md`, `module/ssot/05_SSOT_tenant-settings.md`, `04_PRD.md`

## 1. Purpose
This module manages tenant-scoped office and location records used for organization structure, employee assignment, and future attendance and holiday logic.

It owns:
- office create/update/list/archive operations
- HQ marker and office status
- office timezone and contact metadata
- direct office-level work-schedule assignment controls in the settings workspace

It does not own:
- tenant lifecycle state
- employee records themselves
- attendance captures or holiday records

## 2. v1 Scope
Offices in the first pass support:
- office name
- country
- timezone
- contact number
- contact email
- active/inactive state
- HQ flag

Later planned scope:
- address and region metadata
- employee counts
- holiday calendar linkage
- deeper attendance and holiday location-aware rules beyond direct assignment

## 3. Data Ownership

Primary tables:
- `offices`

Minimum fields:
- `id`
- `tenant_id`
- `name`
- `country`
- `timezone`
- `contact_number`
- `contact_email`
- `is_hq`
- `status`
- `created_at`
- `updated_at`

## 4. Interface Contracts

Required behaviors:
- `listOffices(tenantId, ctx)`
- `createOffice(input, ctx)`
- `updateOffice(input, ctx)`
- `archiveOffice(officeId, ctx)`
- `getOfficeById(officeId, tenantId, ctx)`

HTTP surfaces implemented:
- `GET /api/tenant/offices`
- `POST /api/tenant/offices`
- `GET /api/tenant/offices/[officeId]`
- `PATCH /api/tenant/offices/[officeId]`
- `DELETE /api/tenant/offices/[officeId]`

Tenant admin UI surfaces implemented:
- `/app/settings/offices`
- add/edit office drawer in the settings workspace

## 5. Business Rules
- office names must be unique within a tenant
- only one office may be marked HQ within a tenant at a time
- archived offices cannot be assigned in new downstream flows
- archived offices cannot receive new work-schedule assignments
- timezone must be a valid IANA timezone value

## 6. Failure Cases
- duplicate office name in tenant -> conflict
- invalid timezone -> validation error
- cross-tenant office lookup -> not found
- assigning work schedule to archived office -> conflict
- unauthorized management attempt -> forbidden

## 7. Audit Requirements
Audit events required for:
- office created
- office updated
- office archived
- HQ office changed

## 8. Dependency Notes
- employees should later consume office selection from this module
- work schedules may be assigned directly to offices as one layer of the resolved employee schedule fallback
- attendance and holidays should later consume office timezone and location data from this module

## 9. SSOT Rule
Office management code must match this contract. When employee, attendance, or holiday modules begin consuming office data, update this SSOT and the dependent SSOTs together.
